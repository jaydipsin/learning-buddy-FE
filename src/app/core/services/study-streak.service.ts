import { HttpClient } from '@angular/common/http';
import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, timeout } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';
import { authStore } from '../../features/auth/store/auth.store';
import { StudyStreak } from '../../shared/models/global.interface';

export interface StreakEvent {
  key: string;
  days: number;
  broken: boolean;
  best: number;
}

export function streakEvent(streak: StudyStreak, owner: string): StreakEvent | null {
  const broken = streak.brokenDays > 0;
  if (streak.lastDay == null || (!broken && streak.lastDay !== streak.today)) return null;
  return {
    key: `learningBuddy.streak.${owner}`,
    days: broken ? streak.brokenDays : streak.days,
    broken,
    best: streak.best,
  };
}

export const streakBadges = [1, 3, 7, 14, 30, 60, 100];
export function milestone(days: number): number {
  return streakBadges.filter(value => value <= days).at(-1) ?? 0;
}

@Injectable({ providedIn: 'root' })
export class StudyStreakService {
  private readonly auth = inject(authStore);
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly viewport = window.matchMedia('(max-width: 768px)');
  readonly mobile = signal(this.viewport.matches);
  private readonly pending = signal<StreakEvent | null>(null);
  readonly event = this.pending.asReadonly();
  readonly progress = computed(() => this.auth.userData()?.studyStreak);
  private request?: Subscription;
  private midnight?: ReturnType<typeof setTimeout>;
  private seen = '';

  constructor() {
    const resize = () => this.mobile.set(this.viewport.matches);
    this.viewport.addEventListener('change', resize);
    this.destroy.onDestroy(() => this.viewport.removeEventListener('change', resize));
    effect(() => {
      const user = this.auth.userData();
      const progress = user?.studyStreak;
      clearTimeout(this.midnight);
      if (!user || !progress) {
        this.pending.set(null);
        return;
      }
      const event = streakEvent(progress, user.id);
      const id = this.eventId(progress);
      this.pending.set(event && !this.wasSeen(event.key, id) ? event : null);
      this.midnight = setTimeout(() => this.refresh(), progress.resetsInMs + 100);
    });
    this.destroy.onDestroy(() => clearTimeout(this.midnight));
  }

  refresh(): void {
    const owner = this.auth.userData()?.id;
    if (!owner || document.hidden) return;
    this.request?.unsubscribe();
    this.request = this.http.get<{ data: StudyStreak }>(BASE_BACKEND_URL + '/api/user/streak')
      .pipe(timeout(10000), takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ({ data }) => {
          if (data && this.auth.userData()?.id === owner) this.auth.applyStudyStreak(data);
        },
        error: () => { /* Keep the last confirmed streak until the next refresh. */ },
      });
  }

  acknowledge(): void {
    const event = this.pending();
    const progress = this.progress();
    if (!event || !progress) return;
    const id = this.eventId(progress);
    this.seen = event.key + id;
    try { localStorage.setItem(event.key, id); } catch { /* Private browsing still works in memory. */ }
    this.pending.set(null);
  }

  private eventId(progress: StudyStreak): string {
    return (progress.brokenDays ? 'broken:' : 'earned:') + progress.lastDay;
  }

  private wasSeen(key: string, id: string): boolean {
    if (this.seen === key + id) return true;
    try { return localStorage.getItem(key) === id; } catch { return false; }
  }
}
