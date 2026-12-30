import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ActiveMockTestService } from '../../core/services/active-mock-test.service';
import { HeaderComponent } from '../../shared/components/header/header';
import { StudyStreakService } from '../../core/services/study-streak.service';
import { StreakCelebration } from '../../shared/components/streak-celebration/streak-celebration';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [HeaderComponent, RouterOutlet, StreakCelebration],
  templateUrl: './layout.html',
  styleUrl: './layout.css',
  host: {
    '(window:focus)': 'refreshAttempt()',
    '(document:visibilitychange)': 'refreshAttempt()',
  },
})
export class Layout implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  readonly mockTest = inject(ActiveMockTestService);
  readonly streak = inject(StudyStreakService);
  readonly endingAttempt = signal(false);
  readonly attemptError = signal('');

  private readonly navigation = this.router.events.pipe(filter((event) => event instanceof NavigationEnd));
  private readonly currentUrl = toSignal(this.navigation.pipe(map((event) => event.urlAfterRedirects)), {
    initialValue: this.router.url,
  });
  readonly focusedAttempt = computed(() => {
    const path = this.currentUrl().split(/[?#]/)[0];
    return path === '/student/mock-test/attempt' || path.startsWith('/student/blitz/match/');
  });
  readonly bannerAttempt = computed(() =>
    this.focusedAttempt()
      ? null
      : this.mockTest.activeAttempt(),
  );
  readonly canCelebrate = computed(() => {
    if (!this.focusedAttempt()) return true;
    const url = this.router.parseUrl(this.currentUrl());
    return this.currentUrl().startsWith('/student/mock-test/attempt') &&
      !!this.mockTest.completedAttempt() && this.mockTest.completedAttempt() === url.queryParams['attemptId'];
  });

  readonly timeLeft = computed(() => {
    const seconds = this.mockTest.remainingSeconds();
    return [
      Math.floor(seconds / 3600),
      Math.floor((seconds % 3600) / 60),
      seconds % 60,
    ].map((part) => String(part).padStart(2, '0')).join(':');
  });

  constructor() {
    // The layout survives page changes, so every student page shares a single reminder.
    this.navigation.pipe(takeUntilDestroyed()).subscribe(() => this.refreshAttempt());
  }

  ngOnInit(): void {
    this.refreshAttempt();
  }

  ngOnDestroy(): void {
    this.mockTest.clear();
  }

  refreshAttempt(): void {
    if (document.hidden) return;
    void this.mockTest.refresh();
    if (!this.focusedAttempt()) this.streak.refresh();
  }

  async endActiveAttempt(): Promise<void> {
    const selected = this.bannerAttempt();
    if (!selected || this.endingAttempt()) return;
    this.endingAttempt.set(true);
    this.attemptError.set('');
    try {
      // Reload the answer count so the confirmation reflects saved work from other tabs too.
      await this.mockTest.refresh();
      const attempt = this.bannerAttempt();
      if (attempt?.attemptId === selected.attemptId
        && await (attempt.status === 'ready'
          ? this.mockTest.confirmEnd(attempt.answeredCount, attempt.questionCount, true)
          : this.mockTest.confirmEnd(attempt.answeredCount, attempt.questionCount))) {
        await this.mockTest.complete(attempt.attemptId);
      }
    } catch {
      this.attemptError.set('Could not end the test. Please try again.');
    } finally {
      this.endingAttempt.set(false);
    }
  }
}
