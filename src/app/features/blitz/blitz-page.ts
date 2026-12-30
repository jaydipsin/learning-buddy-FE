import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { AlertController } from '@ionic/angular/standalone';
import { filter, map } from 'rxjs';
import { StudyIcon } from '../../shared/components/ui';
import { authStore } from '../auth/store/auth.store';
import { StudyStreakService } from '../../core/services/study-streak.service';
import { BlitzLive } from './blitz-live';
import { BlitzHero } from './blitz-hero';
import { BlitzArena } from './blitz-arena';
import { BlitzApi } from './blitz-api';
import { BlitzLobby } from './blitz-lobby';
import { BlitzResultView } from './blitz-result';
import { BlitzSession } from './blitz-session';
import { BlitzState, terminal } from './blitz-state';

@Component({
  selector: 'app-blitz-page',
  imports: [RouterLink, StudyIcon, BlitzLive,
    BlitzHero, BlitzArena, BlitzLobby, BlitzResultView],
  host: {
    '(document:visibilitychange)': 'resume()',
    '(window:focus)': 'resume()',
  },
  template: `
    @if (session(); as game) {
      @let state = game.state();
      @let left = game.remaining(state?.deadline);
      @let opponent = state?.opponentName || 'Opponent';
      @let lobby = !routeInfo().matchId && (!state || state.phase === 'idle' || terminal(state));
      @let arena = state?.phase === 'waiting' || state?.phase === 'countdown';
      @if (lobby || arena) {
        <app-blitz-hero [compact]="arena" />
      } @else {
        <header class="lb-cluster" [class.live-header]="state?.phase === 'playing' || state?.phase === 'pending'">
          <h1 class="lb-title"><app-study-icon name="bolt" />{{ state?.phase === 'finished' ? 'Blitz result' : 'Blitz' }}</h1>
          @if (state?.phase === 'playing' || state?.phase === 'pending') {
            <span class="course" [title]="courseName()">{{ courseName() }}</span>
          }
          @if (state?.phase === 'playing') {
            <button type="button" class="btn-ghost" [disabled]="!game.canAct()" (click)="confirmLeave(game, state!)">
              <app-study-icon name="close" />Leave match
            </button>
          } @else if (state?.phase !== 'pending' && (state?.phase !== 'finished' || terminal(state!))) {
            <a class="btn-ghost" [routerLink]="routeInfo().matchId ? '/student/blitz' : '/student/dashboard'">
              {{ routeInfo().matchId ? 'Back to lobby' : 'Dashboard' }}
            </a>
          }
        </header>
      }

      @if (game.connection() === 'replaced') {
        <p role="alert">Blitz is open in another tab.</p>
        <button class="btn-secondary" (click)="game.reconnect()">Resume here</button>
      } @else if (game.connection() === 'offline') {
        <div class="lb-cluster">
          <p role="alert">{{ game.error() }}</p>
          <button class="btn-secondary" (click)="game.reconnect()">Reconnect</button>
        </div>
      } @else if (game.connection() === 'connecting' || game.connection() === 'syncing') {
        <p role="status">{{ routeInfo().resultPage ? 'Loading result…' : 'Connecting to Blitz…' }}</p>
      }
      @if (game.actionError()) { <p role="alert">{{ game.actionError() }}</p> }

      @if (lobby) {
        @if (state?.phase === 'finished') {
          <a class="btn-secondary" [routerLink]="['/student/blitz/result', state?.matchId]">View last result</a>
        } @else if (state?.phase === 'canceled') {
          <p role="status">{{ state?.matchId ? 'Match canceled.' : 'Search canceled.' }}</p>
        } @else if (state?.phase === 'abandoned') {
          <p role="status">The match ended without a winner.</p>
        }
        <app-blitz-lobby [autoPlay]="autoPlay()" [busy]="!!game.pending()" [blocked]="!state || !game.canAct()"
          (join)="join(game, $event)" />
      } @else if (state) {
        @if (arena) {
          <app-blitz-arena [state]="state" [course]="courseName()" [elapsed]="game.searchSeconds()"
            [countdown]="left" [canAct]="game.canAct()" [name]="auth.userData()?.userName || 'You'"
            [avatar]="auth.userData()?.avatar" (cancel)="cancel(game, state)" />
        } @else if (state.phase === 'finished' && state.result) {
          <app-blitz-result [result]="state.result" [myName]="state.myName || 'You'" [myAvatar]="state.myAvatar || auth.userData()?.avatar" [opponentAvatar]="state.opponentAvatar" [opponent]="opponent" [questionCount]="state.questionCount ?? 10" />
        } @else if (state.phase === 'playing' || state.phase === 'pending') {
          <app-blitz-live [state]="state" [seconds]="left" [opponent]="opponent"
            [avatar]="auth.userData()?.avatar" [options]="options()" [chosen]="selected()"
            [blocked]="!game.canAct() || !left" (choose)="answer(game, state, $event)" />
        }
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-4);
      max-width: 1400px;
      --blitz-panel: color-mix(in srgb, var(--color-surface) 84%, var(--color-primary-light));
      --blitz-tint: color-mix(in srgb, var(--color-primary-light) 78%, var(--color-surface));
      --blitz-border: color-mix(in srgb, var(--color-surface) 80%, var(--color-primary-border));
      --blitz-shadow: 0 12px 28px rgba(var(--color-primary-rgb), .12);
      margin-inline: auto;
      padding-block: var(--space-5);
      color: var(--color-text-main);
      font: var(--weight-medium) var(--text-body)/var(--leading-body) var(--font-body);
      overflow-wrap: anywhere;
    }
    .lb-title { display: flex; align-items: center; gap: 10px; font-weight: 800; letter-spacing: -.05em; }
    h1 app-study-icon { --icon-size: 32px; color: var(--color-primary); }
    :host:has(app-blitz-hero) { padding-top: 0; gap: 12px; }
    :host:has(app-blitz-hero) > :is(app-blitz-lobby, app-blitz-arena) { z-index: 1; }
    :host > a { justify-self: end; }
    :host > [role="status"], :host > [role="alert"] { font-size: var(--text-label); }
    :host:has(app-blitz-live) { max-width: 960px; gap: 12px; padding-top: 10px; }
    header { justify-content: space-between; }
    .live-header { flex-wrap: nowrap; gap: 12px; }
    .live-header h1 { font-size: 26px; font-style: italic; }
    .live-header .course {
      color: var(--color-text-muted); font-size: var(--text-label); text-overflow: ellipsis;
      overflow: hidden; white-space: nowrap; margin-right: auto;
    }
    .live-header button { flex: none; padding-inline: var(--space-2); }
    .live-header button app-study-icon { --icon-size: 16px; }
    p { margin: 0; }
    [role="alert"] { color: var(--color-danger); }
    @media (prefers-reduced-motion: no-preference) {
      :host { animation: appear 300ms ease-out; }
      @keyframes appear { from { opacity: 0; transform: translateY(6px); } }
    }
  `,
})
export class BlitzPage {
  readonly auth = inject(authStore);
  private readonly streak = inject(StudyStreakService);
  private readonly api = inject(BlitzApi);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  private readonly route = inject(ActivatedRoute);
  private readRoute() {
    const child = this.route.snapshot.firstChild;
    return { matchId: child?.paramMap.get('matchId') ?? undefined, resultPage: !!child?.data['resultPage'] };
  }

  readonly routeInfo = toSignal(this.router.events.pipe(
    filter(event => event instanceof NavigationEnd), map(() => this.readRoute()),
  ), { initialValue: this.readRoute() });
  readonly autoPlay = signal(this.route.snapshot.queryParamMap.get('play') === '1');
  readonly session = signal<BlitzSession | null>(null);
  private readonly finishedMatch = computed(() => {
    const state = this.session()?.state();
    return state?.phase === 'finished' && state.result?.opponent ? state.matchId : undefined;
  });
  readonly terminal = terminal;
  readonly labels = ['A', 'B', 'C', 'D'];
  readonly options = computed(() => this.session()?.state()?.question?.options.map(
    (text, i) => ({ label: this.labels[i], text }),
  ) ?? []);
  readonly selected = computed(() => {
    const command = this.session()?.pending()?.command;
    return command?.event === 'match:answer' ? this.labels[command.data.optionIndex] : undefined;
  });
  readonly courseName = computed(() => {
    const id = this.session()?.state()?.courseId;
    return this.auth.userData()?.course?.find(course => course.id === id)?.name ?? 'Your course';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.session()?.close());
    effect(() => {
      if (this.finishedMatch()) untracked(() => this.streak.refresh());
    });
    effect(() => {
      const { matchId, resultPage } = this.routeInfo();
      const game = untracked(this.session);
      // A navigation to the current match or result keeps its socket and server clock.
      if (game && (game.matchId === matchId || (matchId && game.state()?.matchId === matchId))) return;
      game?.close();
      const next = untracked(() => new BlitzSession(this.api, this.auth, matchId, resultPage));
      this.session.set(next);
      untracked(() => next.start());
    });

    effect(() => {
      const game = this.session();
      if (!game) return;
      if (!game.current()) {
        game.close();
        this.session.set(null);
        return;
      }
      const state = game.state();
      if (!state) return;
      if (state.phase !== 'idle' && !terminal(state)) this.autoPlay.set(false);
      const route = this.routeInfo();
      if (state.phase === 'canceled' || state.phase === 'abandoned') {
        if (route.matchId) void this.router.navigate(['/student/blitz'], { replaceUrl: true });
      } else if (state.matchId && state.phase === 'finished' && !route.resultPage &&
        (route.matchId || !terminal(state))) {
        void this.router.navigate(['/student/blitz/result', state.matchId], { replaceUrl: true });
      } else if (state.matchId && !route.matchId && state.phase !== 'finished') {
        void this.router.navigate(['/student/blitz/match', state.matchId], { replaceUrl: true });
      }
    });
  }

  join(game: BlitzSession, data: { courseId: string }) {
    if (this.autoPlay()) {
      this.autoPlay.set(false);
      void this.router.navigate(['/student/blitz'], { replaceUrl: true });
    }
    game.send({ event: 'queue:join', data });
  }

  answer(game: BlitzSession, state: BlitzState, label: string) {
    const optionIndex = this.labels.indexOf(label);
    if (optionIndex < 0 || !state.matchId || state.roundIndex == null) return;
    game.send({ event: 'match:answer', data: { matchId: state.matchId, roundIndex: state.roundIndex, optionIndex } });
  }

  cancel(game: BlitzSession, state: BlitzState) {
    if (state.phase === 'waiting') game.send({ event: 'queue:cancel', data: {} });
    else if (state.matchId) game.send({ event: 'match:leave', data: { matchId: state.matchId, intent: 'cancel' } });
  }

  async confirmLeave(game: BlitzSession, state: BlitzState) {
    if (!state.matchId) return;
    const alert = await this.alerts.create({
      header: 'Forfeit this match?',
      message: 'Leaving now ends your battle.',
      buttons: [{ text: 'Stay', role: 'cancel' }, { text: 'Forfeit', role: 'confirm' }],
    });
    const dismissed = alert.onDidDismiss();
    await alert.present();
    const { role } = await dismissed;
    if (role === 'confirm' && game.current() && game.state()?.phase === 'playing') {
      game.send({ event: 'match:leave', data: { matchId: state.matchId, intent: 'forfeit' } });
    }
  }

  resume() {
    const game = this.session();
    if (!document.hidden && game?.connection() === 'live') void game.sync();
  }
}
