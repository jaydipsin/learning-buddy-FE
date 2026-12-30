import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AlertController } from '@ionic/angular/standalone';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { authStore } from '../auth/store/auth.store';
import { DashboardService } from '../../core/services/dashboard.service';
import { StudyStreakService } from '../../core/services/study-streak.service';
import { BlitzApi } from './blitz-api';
import { BlitzPage } from './blitz-page';
import { Ack, BlitzState } from './blitz-state';

vi.mock('@ionic/angular/standalone', () => ({ AlertController: class {} }));

const idle: BlitzState = { phase: 'idle', serverTime: 1000 };
const waiting: BlitzState = {
  phase: 'waiting', courseId: 'physics', durationSeconds: 120, serverTime: 2000, questionCount: 10,
};
const countdown: BlitzState = {
  ...waiting, phase: 'countdown', matchId: 'match', myName: 'Alice', opponentName: 'Sam',
  serverTime: 3000, deadline: 6000, startsAt: 6000, endsAt: 126000, version: 1,
};
const playing: BlitzState = {
  ...countdown, phase: 'playing', serverTime: 7000, deadline: 126000, roundIndex: 0, version: 2,
  progress: 0, opponentProgress: 0, question: { prompt: 'What is 2 + 2?', options: ['4', '5', '6', '7'] },
};
const next: BlitzState = {
  ...playing, roundIndex: 1, progress: 1, version: 3, serverTime: 7100,
  question: { prompt: 'What is 3 + 2?', options: ['5', '6', '7', '8'] },
};
const pending: BlitzState = {
  ...countdown, phase: 'pending', deadline: 126000, progress: 10, opponentProgress: 4, version: 12,
};
const early: BlitzState = {
  ...pending, phase: 'finished', version: 13,
  result: { outcome: 'win', reason: 'Victory secured.', me: { correct: 9, attempted: 10, completionMs: 22000, status: 'finished' } },
};
const finished: BlitzState = {
  ...early, deadline: undefined, version: 20,
  result: {
    ...early.result!,
    opponent: { correct: 7, attempted: 8, completionMs: 120000, status: 'timed-out' },
    review: [{ ...playing.question!, selectedOption: 0, correctOption: 0, explanation: 'Two plus two is four.' }],
  },
};

class GameSocket {
  connected = false;
  private readonly listeners = new Map<string, (state?: BlitzState) => void>();
  constructor(public state: BlitzState) {}

  on(event: string, listener: (state?: BlitzState) => void) {
    this.listeners.set(event, listener);
  }

  connect() {
    this.connected = true;
    this.listeners.get('connect')?.();
  }

  disconnect() {
    this.connected = false;
    this.listeners.get('disconnect')?.();
  }

  removeAllListeners() {
    this.listeners.clear();
  }

  push(state: BlitzState) {
    this.state = state;
    this.listeners.get('blitz:state')?.(state);
  }

  replace() {
    this.listeners.get('blitz:replaced')?.();
  }

  timeout() {
    return this;
  }

  readonly emitWithAck = vi.fn(async (_event: string, _data: object): Promise<Ack> => ({
    ok: true, state: this.state,
  }));
}

async function setup(initial: BlitzState, url = '/student/blitz', unavailable = false) {
  const socket = new GameSocket(initial);
  const api = {
    snapshot: vi.fn(() => of(socket.state)),
    configuration: vi.fn((_courseId: string) => of([120])),
    socket: vi.fn(() => socket),
  };
  const account = signal({ id: 'alice', course: [{ id: 'physics', name: 'Physics' }] });
  if (unavailable) api.configuration.mockReturnValueOnce(throwError(() => new Error('Unavailable')));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'student/blitz', component: BlitzPage, children: [
        { path: 'match/:matchId', children: [] },
        { path: 'result/:matchId', data: { resultPage: true }, children: [] },
      ] }]),
      { provide: AlertController, useValue: {} },
      { provide: BlitzApi, useValue: api },
      { provide: DashboardService, useValue: { getDashboardDetails: () => of({ blitz: null }) } },
      { provide: StudyStreakService, useValue: { refresh: vi.fn() } },
      { provide: authStore, useValue: { userData: account, sessionVersion: signal(1), accessToken: signal('token') } },
    ],
  });
  const harness = await RouterTestingHarness.create();
  const page = await harness.navigateByUrl(url, BlitzPage);
  const root = harness.routeNativeElement!;
  const router = TestBed.inject(Router);
  const render = async () => {
    // The mock socket completes outside Angular's pending task tracker.
    await Promise.resolve();
    await Promise.resolve();
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const button = (text: string) => {
    const control = [...root.querySelectorAll('button')].find(item => item.textContent?.trim() === text);
    expect(control, text).toBeDefined();
    return control!;
  };
  await render();
  return { page, root, socket, api, account, router, render, button };
}

describe('Blitz page and session', () => {
  it('resolves the selected course before joining and lets the student recheck availability', async () => {
    const { root, account, api, socket, render, button } = await setup(idle);
    account.set({ id: 'alice', course: [{ id: 'physics', name: 'Physics' }, { id: 'chemistry', name: 'Chemistry' }] });
    await render();
    expect(root.querySelector('app-battle-rules')?.textContent).toMatch(/10\s*Questions\s*120 s\s*Time limit/);
    expect(root.querySelector('[role="tablist"]')).toBeNull();
    const nextCourse = new Subject<number[]>();
    api.configuration.mockReturnValueOnce(nextCourse);
    const select = root.querySelector('select')!;
    select.value = 'chemistry';
    select.dispatchEvent(new Event('change'));
    TestBed.tick();
    expect(button('Find Opponent').disabled).toBe(true);
    nextCourse.next([]);
    nextCourse.complete();
    await render();
    expect(root.textContent).toContain('unavailable for this course');
    api.configuration.mockReturnValueOnce(of([90]));
    button('Check again').click();
    await render();
    expect(root.querySelector('app-battle-rules')?.textContent).toMatch(/10\s*Questions\s*90 s\s*Time limit/);
    button('Find Opponent').click();
    expect(socket.emitWithAck).toHaveBeenLastCalledWith('queue:join', {
      courseId: 'chemistry', requestId: expect.any(String),
    });
  });

  it('retries failed availability checks and reconnects only when requested after replacement', async () => {
    const { root, api, socket, render, button } = await setup(idle, '/student/blitz', true);
    expect(root.textContent).toContain('Could not load Blitz');
    button('Try again').click();
    await render();
    expect(button('Find Opponent').disabled).toBe(false);
    socket.replace();
    await render();
    expect(button('Find Opponent').disabled).toBe(true);
    expect(socket.connected).toBe(false);
    expect(api.socket).toHaveBeenCalledTimes(1);
    button('Resume here').click();
    await render();
    expect(socket.connected).toBe(true);
    expect(button('Find Opponent').disabled).toBe(false);
  });

  it('starts a dashboard search once, shows the selected course and supports cancellation', async () => {
    const { root, socket, render, button, router } = await setup(idle, '/student/blitz?play=1');
    expect(socket.emitWithAck.mock.calls.filter(([event]) => event === 'queue:join')).toHaveLength(1);
    expect(router.url).toBe('/student/blitz');
    socket.push({ ...waiting, matchPoints: 0 });
    await render();
    expect(root.textContent).toContain('Physics');
    expect(root.textContent).toContain('Searching for opponent');
    expect(root.querySelector('[role="timer"]')?.textContent).toContain('0:00');
    expect(root.textContent).not.toContain('0/10');
    expect(root.querySelector('app-blitz-radar')).not.toBeNull();
    socket.state = { phase: 'canceled', serverTime: 2200 };
    button('Cancel Matchmaking').click();
    await render();
    expect(button('Find Opponent').disabled).toBe(false);
    expect(socket.emitWithAck.mock.calls.filter(([event]) => event === 'queue:join')).toHaveLength(1);
  });

  it('shows only Cancel during countdown and returns home after cancellation despite stale events', async () => {
    const { socket, api, root, render, button, router } = await setup(idle);
    socket.state = countdown;
    button('Find Opponent').click();
    await render();
    expect(router.url).toBe('/student/blitz/match/match');
    expect(root.querySelector('[role="timer"]')?.textContent).toMatch(/Starting in\s*3 s/);
    expect(root.textContent).toContain('Sam');
    expect(root.querySelector('.player img')?.getAttribute('src')).toBe('/assets/avatars/happy.webp');
    expect(root.textContent).not.toContain('Searching for opponent');
    expect(root.querySelector('app-blitz-radar')).toBeNull();
    expect(root.querySelectorAll('button, a')).toHaveLength(1);
    expect(api.socket).toHaveBeenCalledTimes(1);
    socket.state = { ...countdown, phase: 'canceled', version: 2, serverTime: 4000 };
    button('Cancel').click();
    await render();
    expect(socket.emitWithAck).toHaveBeenLastCalledWith('match:leave', {
      matchId: 'match', intent: 'cancel', requestId: expect.any(String),
    });
    expect(router.url).toBe('/student/blitz');
    socket.push(playing);
    await render();
    expect(button('Find Opponent').disabled).toBe(false);
    expect(root.querySelector('app-answer-options')).toBeNull();
  });

  it('sends one answer, waits for acceptance and advances independently of opponent progress', async () => {
    const { socket, root, render, page } = await setup(playing, '/student/blitz/match/match');
    expect(root.textContent).toContain('Question 1 of 10');
    expect(root.querySelectorAll('[role="timer"]')).toHaveLength(1);
    let respond!: (ack: Ack) => void;
    socket.emitWithAck.mockReturnValueOnce(new Promise(resolve => respond = resolve));
    root.querySelector<HTMLInputElement>('input[value="A"]')!.click();
    page.answer(page.session()!, playing, 'B');
    await render();
    expect(socket.emitWithAck).toHaveBeenLastCalledWith('match:answer', {
      matchId: 'match', roundIndex: 0, optionIndex: 0, requestId: expect.any(String),
    });
    expect(root.querySelector('fieldset')?.disabled).toBe(true);
    expect(root.textContent).toContain('Question 1 of 10');
    respond({ ok: true, state: next });
    await render();
    expect(root.textContent).toContain('Question 2 of 10');
    expect(root.textContent).toContain('You · 1/10 completed');
    expect(root.textContent).toContain('Opponent · 0/10 completed');
    socket.push({ ...next, version: 4, opponentProgress: 3 });
    await render();
    expect(root.textContent).toContain('Question 2 of 10');
    expect(root.textContent).toContain('Opponent · 3/10 completed');
    socket.push(playing);
    await render();
    expect(root.textContent).toContain('Question 2 of 10');
  });

  it('automatically resends an unconfirmed answer once with the same request ID', async () => {
    const { page, socket, render, root } = await setup(playing, '/student/blitz/match/match');
    socket.emitWithAck.mockRejectedValueOnce(new Error('Lost acknowledgment'))
      .mockResolvedValueOnce({ ok: true, state: playing })
      .mockResolvedValueOnce({ ok: true, state: next });
    await page.session()!.send({ event: 'match:answer', data: { matchId: 'match', roundIndex: 0, optionIndex: 2 } });
    await render();
    const attempts = socket.emitWithAck.mock.calls.filter(([event]) => event === 'match:answer');
    expect(attempts).toHaveLength(2);
    expect(attempts[0][1]).toEqual(attempts[1][1]);
    expect(root.textContent).toContain('Question 2 of 10');
    expect(root.textContent).not.toContain('Retry');
  });

  it('keeps the same question after rejection and restores progress after reconnect', async () => {
    const { socket, render, root, button } = await setup(playing, '/student/blitz/match/match');
    socket.emitWithAck.mockResolvedValueOnce({ ok: false, code: 409, message: 'Rejected' });
    root.querySelector<HTMLInputElement>('input[value="A"]')!.click();
    await render();
    expect(root.textContent).toContain('Question 1 of 10');
    expect(root.querySelector('fieldset')?.disabled).toBe(false);
    socket.disconnect();
    await render();
    socket.state = next;
    button('Reconnect').click();
    await render();
    expect(root.textContent).toContain('Question 2 of 10');
  });

  it('keeps the connection for pending and private victory until the review arrives', async () => {
    const { root, socket, api, render, router } = await setup(playing, '/student/blitz/match/match');
    socket.push(pending);
    await render();
    expect(root.textContent).toContain('Result pending');
    expect(root.querySelector('app-answer-options')).toBeNull();
    socket.push(early);
    await render();
    expect(router.url).toBe('/student/blitz/result/match');
    expect(root.textContent).toContain('You won');
    expect(root.querySelector('table, details, a')).toBeNull();
    expect(api.socket).toHaveBeenCalledTimes(1);
    expect(api.snapshot).not.toHaveBeenCalled();
    socket.push(finished);
    await render();
    expect(root.textContent).toContain('90%');
    expect(root.textContent).toContain('70%');
    expect(root.textContent).toContain('Timed out');
    expect(root.textContent).toContain('Two plus two is four.');
    await router.navigateByUrl('/student/blitz');
    await render();
    expect(root.textContent).toContain('Find Opponent');
  });

  it('loads a private victory after refresh and subscribes for the final result', async () => {
    const { root, socket, api, render } = await setup(early, '/student/blitz/result/match');
    expect(api.snapshot).toHaveBeenCalledWith('match', true);
    expect(socket.connected).toBe(true);
    expect(root.querySelector('table')).toBeNull();
    socket.push(finished);
    await render();
    expect(root.textContent).toContain('Two plus two is four.');
  });

  it('loads saved results via HTTP without opening a live session', async () => {
    const { root, api } = await setup(finished, '/student/blitz/result/match');
    expect(api.snapshot).toHaveBeenCalledWith('match', true);
    expect(api.socket).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Your answer');
    expect(root.textContent).toContain('Correct answer');
  });

  it('ignores updates after a change of account and closes the socket', async () => {
    const { page, socket, account, render } = await setup(playing, '/student/blitz/match/match');
    const old = page.session()!;
    account.set({ id: 'bob', course: [] });
    socket.push(finished);
    await render();
    expect(old.state()).toEqual(playing);
    expect(page.session()).toBeNull();
    expect(socket.connected).toBe(false);
  });
});
