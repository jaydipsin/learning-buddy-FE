import { Component, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Subject, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';
import { HistoricalComparison, comparisonRange } from '../dashboard/interface';
import { TimeFormatPipe } from '../../shared/pipes';
import { StudyIcon } from '../../shared/components/ui';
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
  imports: [RouterLink, QuestionPrompt, StudyText, DatePipe, TimeFormatPipe, AttemptDiagram, StudyIcon],
  templateUrl: './attempt-review.html',
  styleUrl: './attempt-review.css',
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
