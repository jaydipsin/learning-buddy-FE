import { Component, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Subject, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';
import { HistoricalComparison, comparisonRange } from '../dashboard/interface';
import { TimeFormatPipe } from '../../shared/pipes';
import { QuestionPrompt } from './question-prompt';
import { StudyText } from './study-text';
import { AttemptDiagram } from './attempt-diagram';

interface ReviewItem {
  id: string; prompt: string; passageText?: string; subject: string; outcome: 'correct' | 'incorrect' | 'unanswered';
  options: { label: string; text: string }[]; selected: string | null; correctLabels: string[]; marks: number;
  diagrams: { ref: string; description?: string }[]; explanation: string | null;
}
interface ReviewResult {
  title: string; submittedAt: string; marks: number; maximum: number; correct: number; incorrect: number;
  unanswered: number; timeTaken: number; format: string; benchmark: HistoricalComparison | null; review?: ReviewItem[];
  courseId?: string; accuracy?: number | null;
  subjects?: { subject: string; marks: number; maximum: number; correct: number; incorrect: number; unanswered: number }[];
}
type ReviewState = { loading: true } | { error: string } | { data: ReviewResult };

@Component({
  imports: [RouterLink, QuestionPrompt, StudyText, DatePipe, TimeFormatPipe, AttemptDiagram],
  templateUrl: './attempt-review.html',
  styles: [`
    :host { display: block; }
    main { max-width: var(--content-reading); margin-inline: auto; padding: var(--space-4); }
    nav, .summary { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
    h1 { font-size: var(--text-title); } h2 { font-size: var(--text-section); }
    img { display: block; max-width: 100%; height: auto; }
    ul { list-style: none; padding: 0; display: grid; gap: var(--space-2); }
    li { display: grid; gap: var(--space-1); border: 1px solid var(--color-border); padding: var(--space-3); border-radius: var(--radius-sm); }
    li.key { border-color: var(--color-success); } small { color: var(--color-text-muted); }
    button[aria-pressed=true] { background: var(--color-primary-light); color: var(--color-primary-text); }
  `],
})
export class AttemptReview {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  readonly retry = new Subject<void>();
  readonly misses = signal(this.route.snapshot.queryParamMap.get('mistakes') === '1');
  readonly position = signal(0);
  readonly range = comparisonRange;
  readonly base = BASE_BACKEND_URL;
  readonly attemptId = toSignal(this.route.paramMap.pipe(map(params => params.get('attemptId'))));
  readonly state = toSignal(combineLatest([this.route.paramMap, this.retry.pipe(startWith(undefined))]).pipe(
    switchMap(([params]) => {
      this.position.set(0);
      return this.http.get<{ data: ReviewResult }>(this.base + '/api/test/attempts/' +
        encodeURIComponent(params.get('attemptId') ?? '') + '/result').pipe(
        map(response => ({ data: response.data })),
        catchError((e: HttpErrorResponse) => of({ error: e.error?.message || 'Couldn’t load the result. Try again.' })),
        startWith({ loading: true } as const),
      );
    }),
  ), { initialValue: { loading: true } as ReviewState });
  readonly items = computed(() => {
    const state = this.state();
    return 'data' in state ? (state.data.review ?? []).map((item, i) => ({ ...item, number: i + 1 }))
      .filter(item => !this.misses() || item.outcome !== 'correct') : [];
  });

  setFilter(missed: boolean) {
    this.misses.set(missed);
    this.position.set(0);
  }
}
