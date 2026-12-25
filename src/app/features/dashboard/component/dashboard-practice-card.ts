import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PracticeScene } from '../../../shared/components/practice-scene/practice-scene';
import { StudyIcon } from '../../../shared/components/ui';

@Component({
  selector: 'app-dashboard-practice-card',
  imports: [RouterLink, PracticeScene, StudyIcon],
  template: `
    <section class="practice">
      <div class="copy">
        @if (active(); as ongoing) {
          <h2>{{ ongoing.status === 'ready' ? 'Your test is ready' : 'Continue your test' }}</h2><p>{{ ongoing.title }}</p>
          <a class="btn-primary" routerLink="/student/mock-test/attempt" [queryParams]="{ attemptId: ongoing.attemptId }">{{ ongoing.status === 'ready' ? 'Open test' : 'Resume test' }}</a>
        } @else {
        <h2>Your next mock test</h2>
        <p>Choose your subjects and set up a practice test.</p>
        <a class="btn-primary" routerLink="/student/mock-test">
          <app-study-icon name="plus" />Create mock test
        </a>
        }
      </div>
      <app-practice-scene [compact]="true" aria-hidden="true" />
    </section>
  `,
  styleUrl: './dashboard-practice-card.css',
})
export class DashboardPracticeCard {
  readonly active = input<{ attemptId: string; title: string; status?: 'ready' | 'in-progress' } | null>(null);
}
