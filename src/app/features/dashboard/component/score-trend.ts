import { Component, computed, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { IDashboardInitialState } from '../interface';
import { DashboardMotion } from './dashboard-motion';

@Component({
  selector: 'app-score-trend',
  imports: [DashboardMotion, DecimalPipe],
  template: `
    @if (chart(); as graph) {
      <figure [appDashboardMotion]="graph">
        <figcaption>Last {{ graph.points.length }} scores</figcaption>
        <svg viewBox="0 0 200 50" role="img" [attr.aria-label]="graph.description">
          <path d="M4 46H196" class="baseline" />
          <path [attr.d]="graph.line + ' L196 46 H4 Z'" class="area" />
          <path [attr.d]="graph.line" pathLength="1" data-score-curve fill="none" />
          @for (point of graph.points; track point.id) {
            <circle [attr.cx]="point.x" [attr.cy]="point.y" r="2.6">
              <title>{{ point.title }} · {{ point.score | number:'1.0-1' }}%</title>
            </circle>
          }
        </svg>
      </figure>
    }
  `,
  styles: [`
    :host { display: block; } :host:empty { display: none; }
    figure { margin: 0; }
    figcaption { font-size: var(--text-caption); color: var(--workspace-ink); }
    svg { display: block; width: 100%; max-height: var(--space-16); overflow: visible; color: var(--workspace-violet); }
    .baseline { fill: none; stroke: var(--workspace-orbit); }
    .area { fill: currentColor; opacity: .12; }
    [data-score-curve] { stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }
    circle { fill: var(--studio-ink); stroke: currentColor; stroke-width: 1.5; }
  `],
})
export class ScoreTrend {
  readonly attempts = input.required<IDashboardInitialState['recentMockTests']>();
  readonly chart = computed(() => {
    const scored = this.attempts().flatMap(test => test.date && typeof test.score === 'number' && Number.isFinite(test.score)
      ? [{ id: test._id, title: test.mockTestLabel || 'Mock test', date: test.date, score: test.score }] : []
    ).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    if (scored.length < 2) return null;
    const scores = scored.map(test => test.score);
    const min = Math.min(0, ...scores);
    const max = Math.max(100, ...scores);
    const points = scored.map((test, index) => ({
      ...test, x: 4 + index * 192 / (scored.length - 1), y: 46 - (test.score - min) * 42 / (max - min),
    }));
    return {
      points,
      line: points.map((point, i) => (i ? 'L' : 'M') + point.x + ' ' + point.y).join(' '),
      description: 'Scores from oldest to newest: ' + points.map(point => point.score + '%').join(', '),
    };
  });
}
