import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal, effect, untracked } from '@angular/core';
import { StudyStreakService, StreakEvent, milestone, streakBadges } from '../../../core/services/study-streak.service';
import { ProgressBarComponent, StudyIcon } from '../../../shared/components/ui';

@Component({
  selector: 'app-study-momentum',
  imports: [DecimalPipe, ProgressBarComponent, StudyIcon],
  templateUrl: './study-momentum.html',
  styleUrl: './study-momentum.css',
})
export class StudyMomentum {
  readonly streak = inject(StudyStreakService);
  readonly progress = this.streak.progress;
  readonly badge = computed(() => milestone(this.progress()?.best ?? 0));
  readonly badges = streakBadges;
  readonly change = signal<StreakEvent | null>(null);
  readonly earnedToday = computed(() => this.progress()?.lastDay === this.progress()?.today && !!this.progress());
  readonly caption = computed(() => {
    const progress = this.progress();
    if (!progress) return 'Streak unavailable';
    if (this.change()?.broken) return 'Streak ended';
    if (this.earnedToday()) return 'Today complete';
    return progress.days ? 'Keep it going' : 'Start today';
  });
  readonly score = input<number | null>();
  readonly testTitle = input<string>();
  readonly status = input('');
  readonly streakWeek = computed(() => {
    const progress = this.progress();
    if (!progress) return [];
    return Array.from({ length: 7 }, (_, index) => {
      const day = progress.today - 6 + index;
      const active = progress.recentStudyDays.includes(day);
      const date = new Date(day * 86_400_000);
      return { day, active, today: day === progress.today, label: 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')[date.getUTCDay()] };
    });
  });

  constructor() {
    effect(() => {
      const event = this.streak.event();
      if (!event || this.streak.mobile()) return;
      this.change.set(event);
      untracked(() => this.streak.acknowledge());
    });
    effect(onCleanup => {
      if (!this.change()) return;
      const timer = setTimeout(() => this.change.set(null), 3200);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
