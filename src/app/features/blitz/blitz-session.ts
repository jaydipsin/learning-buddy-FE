import { computed, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { Socket } from 'socket.io-client';
import { authStore } from '../auth/store/auth.store';
import { BlitzApi } from './blitz-api';
import { Ack, applicable, BlitzState, Command, compareState, terminal } from './blitz-state';

interface Pending {
  command: Command;
  requestId: string;
  uncertain: boolean;
  retried?: boolean;
}

// One instance per route and authenticated account. Socket, HTTP and refresh
// callbacks all check ownership, including the interval before Angular teardown.
export class BlitzSession {
  readonly state = signal<BlitzState | null>(null);
  readonly connection = signal<'connecting' | 'syncing' | 'live' | 'offline' | 'saved' | 'replaced'>('connecting');
  readonly error = signal('');
  readonly actionError = signal('');
  readonly pending = signal<Pending | null>(null);
  readonly canAct = computed(() => this.connection() === 'live' && !this.pending());
  private readonly now = signal(0);
  private receivedAt = 0;
  private searchStartedAt = 0;
  readonly searchSeconds = computed(() => this.state()?.phase === 'waiting'
    ? Math.floor((this.now() - this.searchStartedAt) / 1000) : 0);
  private checkedDeadline?: number;
  private timer?: ReturnType<typeof setInterval>;
  private read?: Subscription;
  private socket?: Socket;
  private closed = false;
  private epoch = 0;
  private syncInFlight = false;
  private syncAgain = false;
  private authAttempted = false;
  private refreshing = false;
  private handshakeToken: string | null = null;
  private readonly owner: string | undefined;
  private readonly version: number;

  constructor(private readonly api: BlitzApi, private readonly auth: InstanceType<typeof authStore>,
    readonly matchId?: string, readonly resultPage = false) {
    this.owner = auth.userData()?.id;
    this.version = auth.sessionVersion();
  }

  current() {
    return !this.closed && !!this.owner && this.auth.userData()?.id === this.owner &&
      this.auth.sessionVersion() === this.version && !!this.auth.accessToken();
  }

  start() {
    if (!this.current()) return;
    if (this.resultPage) this.readSnapshot();
    else this.connect();
  }

  private connect() {
    const socket = this.api.socket(() => this.handshakeToken = this.current() ? this.auth.accessToken() : null);
    this.socket = socket;
    socket.on('connect', () => {
      if (this.current()) void this.sync();
    });
    socket.on('blitz:state', (state: BlitzState) => {
      if (this.current() && socket.connected && !this.refreshing) this.accept(state, false);
    });
    socket.on('blitz:auth-expired', () => void this.restoreAuth());
    socket.on('blitz:replaced', () => {
      if (!this.current()) return;
      this.invalidate();
      this.connection.set('replaced');
      socket.removeAllListeners();
      socket.disconnect();
      this.socket = undefined;
    });
    socket.on('connect_error', (err: Error & { data?: { code?: number } }) => {
      if (!this.current()) return;
      if (err.data?.code === 401) void this.restoreAuth();
      else this.offline('Could not connect to Blitz.');
    });
    socket.on('disconnect', () => {
      if (!this.current()) return;
      this.invalidate();
      if (!this.refreshing) this.offline('Connection lost. Your match clock continues.');
    });
    socket.connect();
    this.timer = setInterval(() => {
      const state = this.state();
      if (!this.current() || !state || terminal(state) || this.connection() === 'replaced') return;
      if (!state.deadline && state.phase !== 'waiting') return;
      this.now.set(performance.now());
      if (state.deadline && this.remaining(state.deadline) === 0 && this.checkedDeadline !== state.deadline &&
        this.connection() === 'live') {
        this.checkedDeadline = state.deadline;
        void this.sync();
      }
    }, 250);
  }

  remaining(deadline?: number) {
    if (deadline == null) return null;
    return this.secondsAt(deadline, this.now());
  }

  private secondsAt(deadline: number, now: number) {
    return Math.max(0, Math.ceil((deadline - (this.state()?.serverTime ?? deadline) -
      (now - this.receivedAt)) / 1000));
  }

  private readSnapshot() {
    this.read?.unsubscribe();
    this.read = this.api.snapshot(this.matchId, this.resultPage).subscribe({
      next: state => {
        if (!this.current() || this.state()) return;
        this.accept(state, true);
        if (terminal(state)) this.connection.set('saved');
        else this.connect();
      },
      error: err => {
        if (this.current() && !this.state()) {
          this.error.set(err?.error?.message || 'Could not load your Blitz activity.');
          if (this.resultPage) this.connection.set('offline');
        }
      },
    });
  }

  private accept(next: BlitzState, snapshot: boolean) {
    if (this.matchId && next.matchId !== this.matchId) return;
    const decision = compareState(this.state(), next, snapshot);
    if (decision === 'sync') {
      void this.sync(true);
      return;
    }
    if (decision !== 'accept') return;
    this.receivedAt = performance.now();
    // The queue snapshot has no join timestamp. Keep the first observed wait across resyncs.
    if (next.phase === 'waiting' && this.state()?.phase !== 'waiting') {
      this.searchStartedAt = this.receivedAt;
    }
    this.now.set(this.receivedAt);
    this.state.set(next);
    const pending = this.pending();
    if (pending && !applicable(pending.command, next)) this.pending.set(null);
  }

  private invalidate() {
    this.epoch++;
    this.syncInFlight = false;
    this.syncAgain = false;
    this.pending.update(pending => pending && { ...pending, uncertain: true });
  }

  private offline(message: string) {
    this.connection.set('offline');
    this.error.set(message);
  }

  private async restoreAuth() {
    const socket = this.socket;
    if (!socket || !this.current() || this.refreshing) return;
    this.refreshing = true;
    this.invalidate();
    socket.disconnect();
    try {
      if (this.authAttempted) {
        this.offline('Blitz could not verify your session. Try reconnecting.');
        return;
      }
      this.authAttempted = true;
      this.error.set('');
      this.connection.set('connecting');
      // HTTP may have already rotated the access token for this account.
      if (this.handshakeToken === this.auth.accessToken()) await this.auth.refreshAccessToken();
      if (this.current()) socket.connect();
    } catch {
      if (this.current()) this.offline('Could not renew your session. Try reconnecting.');
    } finally {
      this.refreshing = false;
    }
  }

  async sync(discover = false) {
    const socket = this.socket;
    if (!socket?.connected || !this.current() || this.refreshing) return;
    if (this.syncInFlight) {
      // The in-flight read may predate a timer boundary or a lost acknowledgment.
      this.syncAgain = true;
      return;
    }
    this.syncInFlight = true;
    const epoch = this.epoch;
    const current = this.state();
    const id = this.matchId ?? (!discover && current && !terminal(current) ? current.matchId : undefined);
    this.connection.set('syncing');
    try {
      const ack: Ack = await socket.timeout(6000).emitWithAck('match:sync', id ? { matchId: id } : {});
      if (!this.current() || epoch !== this.epoch) return;
      if (!ack.ok) {
        if (ack.code === 401) void this.restoreAuth();
        else this.offline(ack.message);
        return;
      }
      if (this.matchId && ack.state.matchId !== this.matchId) {
        this.offline('This match is unavailable.');
        return;
      }
      this.accept(ack.state, true);
      this.connection.set('live');
      this.authAttempted = false;
      this.error.set('');
      const pending = this.pending();
      if (pending?.uncertain) {
        if (pending.retried) {
          this.pending.set(null);
          this.actionError.set('Could not confirm your last action. Check the current state.');
        } else {
          void this.transmit({ ...pending, uncertain: false, retried: true });
        }
      }
    } catch {
      if (this.current() && epoch === this.epoch) this.offline('Could not sync your match.');
    } finally {
      if (epoch === this.epoch) {
        this.syncInFlight = false;
        if (this.syncAgain) {
          this.syncAgain = false;
          void this.sync(true);
        }
      }
    }
  }

  reconnect() {
    if (!this.current() || this.refreshing) return;
    this.error.set('');
    if (this.connection() === 'replaced') {
      this.connection.set('connecting');
      clearInterval(this.timer);
      this.connect();
    } else if (this.resultPage && !this.socket) {
      this.connection.set('connecting');
      this.readSnapshot();
    } else if (this.socket?.connected) {
      void this.sync();
    } else {
      this.connection.set('connecting');
      this.authAttempted = false;
      this.socket?.connect();
    }
  }

  send(command: Command) {
    if (!this.canAct()) return;
    return this.transmit({ command, requestId: crypto.randomUUID(), uncertain: false });
  }

  private async transmit(pending: Pending) {
    const socket = this.socket;
    const state = this.state();
    const { command } = pending;
    if (!socket?.connected || !this.current() || this.connection() !== 'live' || !state ||
      !applicable(command, state)) return;
    if (command.event === 'match:answer' &&
      (state.deadline == null || this.secondsAt(state.deadline, performance.now()) === 0)) {
      this.pending.set(null);
      void this.sync();
      return;
    }
    this.pending.set(pending);
    this.actionError.set('');
    const epoch = this.epoch;
    try {
      const ack: Ack = await socket.timeout(6000).emitWithAck(command.event,
        { ...command.data, requestId: pending.requestId });
      if (!this.current() || epoch !== this.epoch) return;
      if (ack.ok) {
        // A later push may have settled this command while its ack was in flight.
        if (this.pending() === pending) this.pending.set(null);
        // A join acknowledgment carries the authoritative new membership, including
        // when the previous lobby snapshot pointed at a finished match.
        this.accept(ack.state, command.event === 'queue:join');
      } else if (this.pending() === pending) {
        if (ack.code === 401) void this.restoreAuth();
        else {
          this.pending.set(null);
          this.actionError.set(ack.message);
          void this.sync();
        }
      }
    } catch {
      if (!this.current() || epoch !== this.epoch || this.pending() !== pending) return;
      this.pending.set({ ...pending, uncertain: true });
      void this.sync();
    }
  }

  close() {
    this.closed = true;
    this.invalidate();
    clearInterval(this.timer);
    this.read?.unsubscribe();
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
  }
}
