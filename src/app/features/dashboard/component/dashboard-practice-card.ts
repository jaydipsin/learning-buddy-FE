import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudyIcon } from '../../../shared/components/ui';

@Component({
  selector: 'app-dashboard-practice-card',
  imports: [RouterLink, StudyIcon],
  template: `
    <section class="practice">
      <div class="hero-main">
        <div class="copy">
          <span class="journey"><app-study-icon name="spark" /> {{ course() ? 'Your ' + course() + ' journey' : 'Your study journey' }}</span>
          <h2>{{ active() ? (active()?.status === 'ready' ? 'Your test is ready' : 'Continue your test') : 'Practice. Compete. Improve.' }}</h2>
          <p>{{ active()?.title || (canPlayBlitz() ? 'Take mock tests, play Blitz, and get AI-guided study support.' : 'Take mock tests and get AI-guided study support.') }}</p>
        </div>
        <div class="portrait"><img src="/mascots/buddy-reading.webp" width="424" height="480" alt="" /></div>
      </div>
      <div class="actions">
        @if (active(); as ongoing) {
          <a class="btn-primary" routerLink="/student/mock-test/attempt" [queryParams]="{ attemptId: ongoing.attemptId }"><app-study-icon name="play" />{{ ongoing.status === 'ready' ? 'Open test' : 'Resume test' }}</a>
        } @else {
          <a class="btn-primary" routerLink="/student/mock-test"><app-study-icon name="play" />Take a Mock Test</a>
        }
        @if (canPlayBlitz()) { <a class="btn-secondary" routerLink="/student/blitz" [queryParams]="{ play: 1 }"><app-study-icon name="bolt" />Play Blitz</a> }
      </div>
    </section>
  `,
  styleUrl: './dashboard-practice-card.css',
})
export class DashboardPracticeCard {
  readonly course = input('');
  readonly canPlayBlitz = input(false);
  readonly active = input<{ attemptId: string; title: string; status?: 'ready' | 'in-progress' } | null>(null);
}
