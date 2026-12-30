import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular/standalone';
import { firstValueFrom, timeout } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';
import { authStore } from '../../features/auth/store/auth.store';
import { StudyStreakService } from './study-streak.service';

interface ActiveAttempt {
  attemptId: string;
  title: string;
  status: 'ready' | 'in-progress';
  expiresAt: number | null;
  durationSeconds: number;
  serverTime: number;
  questionCount: number;
  answeredCount: number;
}

@Injectable({ providedIn: 'root' })
export class ActiveMockTestService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  private readonly auth = inject(authStore);
  private readonly streak = inject(StudyStreakService);
  readonly completedAttempt = signal<string | null>(null);
  private readonly attemptsUrl = BASE_BACKEND_URL + '/api/test/attempts';
  private readonly snapshot = signal<{ attempt: ActiveAttempt; receivedAt: number } | null>(null);
  private readonly now = signal(Date.now());
  private requestVersion = 0;

  readonly remainingSeconds = computed(() => {
    const snapshot = this.snapshot();
    if (!snapshot) return 0;
    const { attempt, receivedAt } = snapshot;
    // Anchor the display to server time so a hidden tab can catch up as soon as it wakes.
    if (attempt.status === 'ready') return attempt.durationSeconds;
    const remainingMs = (attempt.expiresAt ?? attempt.serverTime) - attempt.serverTime - (this.now() - receivedAt);
    return Math.max(0, Math.ceil(remainingMs / 1000));
  });
  readonly activeAttempt = computed(() => {
    const attempt = this.snapshot()?.attempt ?? null;
    return attempt?.status === 'ready' || this.remainingSeconds() ? attempt : null;
  });

  constructor() {
    let session = this.auth.sessionVersion();
    effect(() => {
      const current = this.auth.sessionVersion();
      if (current !== session) {
        session = current;
        this.clear();
      }
    });
    effect((onCleanup) => {
      if (!this.snapshot() || this.snapshot()?.attempt.status === 'ready') return;
      const timer = setInterval(() => {
        this.now.set(Date.now());
        if (this.remainingSeconds() === 0) {
          this.snapshot.set(null);
          void this.refresh();
        }
      }, 1000);
      onCleanup(() => clearInterval(timer));
    });
  }

  async refresh(): Promise<void> {
    const version = ++this.requestVersion;
    const owner = this.auth.userData()?.id;
    if (!owner) {
      this.clear();
      return;
    }
    try {
      const { data } = await firstValueFrom(
        this.http.get<{ data: ActiveAttempt | null }>(this.attemptsUrl + '/active').pipe(timeout(10000)),
      );
      // Ignore slow responses from before a newer refresh or a confirmed completion.
      if (version !== this.requestVersion || owner !== this.auth.userData()?.id) return;
      const receivedAt = Date.now();
      this.now.set(receivedAt);
      this.snapshot.set(data ? { attempt: data, receivedAt } : null);
    } catch {
      // A brief connection loss should leave the current attempt visible until its deadline.
    }
  }

  clear(): void {
    this.requestVersion += 1;
    this.completedAttempt.set(null);
    this.snapshot.set(null);
  }

  resume(attemptId: string): void {
    void this.router.navigate(['/student/mock-test/attempt'], { queryParams: { attemptId } });
  }

  async confirmEnd(answeredCount: number, questionCount: number, ready = false): Promise<boolean> {
    const alert = await this.alerts.create({
      header: ready ? 'Discard prepared test?' : 'End mock test?',
      message: ready ? 'The prepared test will be discarded without a score.' : `${answeredCount} of ${questionCount} answers are saved. Ending the test will submit those answers. You can’t resume this attempt afterward.`,
      buttons: [
        { text: 'Keep going', role: 'cancel' },
        { text: ready ? 'Discard test' : 'End and submit', role: 'confirm' },
      ],
    });
    const dismissed = alert.onDidDismiss();
    await alert.present();
    const { role } = await dismissed;
    return role === 'confirm';
  }

  async confirmLeave(): Promise<boolean> {
    const alert = await this.alerts.create({
      header: 'Leave test?',
      message: 'The timer will keep running. You can resume your saved progress before time runs out.',
      buttons: [{ text: 'Keep going', role: 'cancel' }, { text: 'Leave test', role: 'confirm' }],
    });
    const dismissed = alert.onDidDismiss();
    await alert.present();
    return (await dismissed).role === 'confirm';
  }

  async complete(attemptId: string): Promise<'completed' | 'expired' | 'abandoned'> {
    const { data } = await firstValueFrom(
      this.http.post<{ data: { status: 'completed' | 'expired' | 'abandoned' } }>(
        this.attemptsUrl + '/' + encodeURIComponent(attemptId) + '/complete', {},
      ).pipe(timeout(10000)),
    );
    if (this.snapshot()?.attempt.attemptId === attemptId) this.clear();
    if (data.status !== 'abandoned') {
      this.completedAttempt.set(attemptId);
      this.streak.refresh();
    }
    void this.refresh();
    return data.status;
  }
}
