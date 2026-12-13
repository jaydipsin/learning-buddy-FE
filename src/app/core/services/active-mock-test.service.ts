import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular/standalone';
import { firstValueFrom } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';

interface ActiveAttempt {
  attemptId: string;
  title: string;
  expiresAt: number;
  serverTime: number;
  questionCount: number;
  answeredCount: number;
}

@Injectable({ providedIn: 'root' })
export class ActiveMockTestService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  private readonly attemptsUrl = BASE_BACKEND_URL + '/api/test/attempts';
  private readonly snapshot = signal<{ attempt: ActiveAttempt; receivedAt: number } | null>(null);
  private readonly now = signal(Date.now());
  private requestVersion = 0;

  readonly remainingSeconds = computed(() => {
    const snapshot = this.snapshot();
    if (!snapshot) return 0;
    const { attempt, receivedAt } = snapshot;
    // Anchor the display to server time so a hidden tab can catch up as soon as it wakes.
    const remainingMs = attempt.expiresAt - attempt.serverTime - (this.now() - receivedAt);
    return Math.max(0, Math.ceil(remainingMs / 1000));
  });
  readonly activeAttempt = computed(() => this.remainingSeconds() ? this.snapshot()?.attempt : null);

  constructor() {
    effect((onCleanup) => {
      if (!this.snapshot()) return;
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
    try {
      const { data } = await firstValueFrom(
        this.http.get<{ data: ActiveAttempt | null }>(this.attemptsUrl + '/active'),
      );
      // Ignore slow responses from before a newer refresh or a confirmed completion.
      if (version !== this.requestVersion) return;
      const receivedAt = Date.now();
      this.now.set(receivedAt);
      this.snapshot.set(data ? { attempt: data, receivedAt } : null);
    } catch {
      // A brief connection loss should leave the current attempt visible until its deadline.
    }
  }

  clear(): void {
    this.requestVersion += 1;
    this.snapshot.set(null);
  }

  resume(attemptId: string): void {
    void this.router.navigate(['/student/mock-test/attempt'], { queryParams: { attemptId } });
  }

  async confirmEnd(answeredCount: number, questionCount: number): Promise<boolean> {
    const alert = await this.alerts.create({
      header: 'End mock test?',
      message: `${answeredCount} of ${questionCount} answers are saved. Ending the test will submit those answers. You can’t resume this attempt afterward.`,
      buttons: [
        { text: 'Keep going', role: 'cancel' },
        { text: 'End and submit', role: 'confirm' },
      ],
    });
    const dismissed = alert.onDidDismiss();
    await alert.present();
    const { role } = await dismissed;
    return role === 'confirm';
  }

  async complete(attemptId: string): Promise<void> {
    await firstValueFrom(
      this.http.post(this.attemptsUrl + '/' + encodeURIComponent(attemptId) + '/complete', {}),
    );
    if (this.snapshot()?.attempt.attemptId === attemptId) this.clear();
    void this.refresh();
  }
}
