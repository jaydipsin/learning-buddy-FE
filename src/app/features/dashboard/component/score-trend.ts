import { Component, computed, input } from '@angular/core';
import { DecimalPipe, DatePipe } from '@angular/common';
import { IDashboardInitialState } from '../interface';
import { DashboardMotion } from './dashboard-motion';

@Component({
  selector: 'app-score-trend',
  imports: [DashboardMotion, DecimalPipe, DatePipe],
  template: `
    @if (chart(); as graph) {
      <figure [appDashboardMotion]="graph">
        <figcaption>Last {{ graph.points.length }} comparable tests</figcaption>
        <svg viewBox="0 0 260 134" role="img" [attr.aria-label]="graph.description">
          <defs><linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
            <stop stop-color="currentColor" stop-opacity=".26"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/>
          </linearGradient></defs>
          @for (tick of graph.ticks; track tick.y) {
            <path [attr.d]="'M35 ' + tick.y + 'H250'" class="baseline" />
            <text x="29" [attr.y]="tick.y + 3" text-anchor="end">{{ tick.value | number:'1.0-0' }}%</text>
          }
          <path [attr.d]="graph.line + ' L250 126 H35 Z'" fill="url(#trend-fill)" />
          <path [attr.d]="graph.line" pathLength="1" data-score-curve fill="none" />
          @for (point of graph.points; track point.id) {
            <circle [attr.cx]="point.x" [attr.cy]="point.y" r="3.1"><title>{{ point.title }} · {{ point.score | number:'1.0-1' }}%</title></circle>
          }
        </svg>
        <div class="dates"><span>{{ graph.points[0].date | date:'MMM d' }}</span><span>{{ graph.points[graph.points.length - 1].date | date:'MMM d' }}</span></div>
      </figure>
    } @else {
      <div class="empty-chart"><p>{{ status() || 'Finish two mock tests of the same type to see your score trend.' }}</p></div>
    }
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    figure { margin: 0; }
    figcaption,.dates { color: var(--color-text-muted); font-size: 11px; }
    .dates { display: flex; justify-content: space-between; padding-left: 12%; }
    svg { display: block; width: 100%; max-height: 200px; margin-top: 6px; color: var(--color-primary); }
    svg text { font: 9px var(--font-body); fill: var(--color-text-muted); }
    .baseline { fill: none; stroke: var(--color-border); stroke-width: .8; }
    [data-score-curve] { stroke: currentColor; stroke-width: 2.1; stroke-linejoin: round; }
    circle { fill: var(--color-surface); stroke: currentColor; stroke-width: 1.8; }
    .empty-chart { display: grid; place-items: center; min-height: 130px; padding: 16px; border-radius: 8px; text-align: center;
      background: repeating-linear-gradient(to top,var(--color-border-subtle) 0 1px,transparent 1px 32px); }
    .empty-chart p { color: var(--color-text-muted); background: var(--color-surface); max-width: 30ch; font-size: 13px; }
  `],
})
export class ScoreTrend {
  readonly status = input('');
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
      ...test, x: 35 + index * 215 / (scored.length - 1), y: 126 - (test.score - min) * 116 / (max - min),
    }));
    return {
      points,
      ticks: [0, .25, .5, .75, 1].map(fraction => ({ value: min + (max - min) * fraction, y: 126 - 116 * fraction })),
      line: points.map((point, i) => (i ? 'L' : 'M') + point.x + ' ' + point.y).join(' '),
      description: 'Scores from oldest to newest: ' + points.map(point => point.score + '%').join(', '),
    };
  });
}
