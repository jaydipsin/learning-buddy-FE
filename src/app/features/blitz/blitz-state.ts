export interface Stats {
  correct: number;
  attempted: number;
  completionMs: number | null;
  status: string;
}

export interface BlitzResult {
  outcome: 'win' | 'loss' | 'draw' | 'no-contest';
  reason: string;
  me: Stats;
  opponent?: Stats;
  review?: {
    prompt: string;
    options: string[];
    correctOption: number;
    selectedOption: number | null;
    explanation?: string;
  }[];
}

export interface BlitzState {
  phase: 'idle' | 'waiting' | 'countdown' | 'playing' | 'pending' | 'finished' | 'canceled' | 'abandoned';
  serverTime: number;
  courseId?: string;
  durationSeconds?: number;
  matchPoints?: number | null;
  opponentMatchPoints?: number | null;
  matchId?: string;
  deadline?: number;
  startsAt?: number;
  endsAt?: number;
  roundIndex?: number;
  questionCount?: number;
  question?: { prompt: string; options: string[] };
  progress?: number;
  opponentProgress?: number;
  myName?: string;
  myAvatar?: string;
  opponentName?: string;
  opponentAvatar?: string;
  result?: BlitzResult;
  version?: number;
}

export type Command =
  | { event: 'queue:join'; data: { courseId: string } }
  | { event: 'queue:cancel'; data: Record<string, never> }
  | { event: 'match:leave'; data: { matchId: string; intent: 'cancel' | 'forfeit' } }
  | { event: 'match:answer'; data: { matchId: string; roundIndex: number; optionIndex: number } };

export type Ack = { ok: true; state: BlitzState } | { ok: false; message: string; code: number };

export function terminal(state: BlitzState) {
  return state.phase === 'canceled' || state.phase === 'abandoned' ||
    (state.phase === 'finished' && !!state.result?.opponent);
}

// A private win is final for the viewer, but its full review can arrive later.
export function compareState(current: BlitzState | null, next: BlitzState, snapshot: boolean) {
  if (current?.matchId !== next.matchId) {
    if (!snapshot) return 'sync';
    return !current || next.serverTime >= current.serverTime ? 'accept' : 'ignore';
  }
  if (!current) return 'accept';
  if (current.matchId) {
    if (current.phase === 'finished' && next.phase !== 'finished') return 'ignore';
    if (terminal(current) && !terminal(next)) return 'ignore';
    if (current.phase === 'pending' && next.phase === 'playing') return 'ignore';
    if ((next.progress ?? 0) < (current.progress ?? 0) && next.phase === 'playing') return 'ignore';
    if (current.version != null && next.version != null && next.version !== current.version) {
      return next.version > current.version ? 'accept' : 'ignore';
    }
  }
  if (!current.matchId && terminal(current) && !terminal(next) && !snapshot) return 'sync';
  return next.serverTime >= current.serverTime ? 'accept' : 'ignore';
}

export function applicable(command: Command, state: BlitzState) {
  switch (command.event) {
    case 'queue:join': return state.phase === 'idle' || terminal(state);
    case 'queue:cancel': return state.phase === 'waiting';
    case 'match:leave': return state.matchId === command.data.matchId &&
      (command.data.intent === 'forfeit' ? state.phase === 'playing' : state.phase === 'countdown');
    case 'match:answer':
      return state.matchId === command.data.matchId && state.phase === 'playing' &&
        state.roundIndex === command.data.roundIndex &&
        Number.isInteger(command.data.optionIndex) && command.data.optionIndex >= 0 &&
        command.data.optionIndex < (state.question?.options.length ?? 0);
  }
}
