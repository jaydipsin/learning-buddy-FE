import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender, Component, computed, DestroyRef, ElementRef, inject, Injector,
  OnDestroy, OnInit, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { distinctUntilChanged, firstValueFrom, map } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';
import { ActiveMockTestService } from '../../core/services/active-mock-test.service';
import {
  ProgressBarComponent,
  QuestionNavPaletteComponent,
  QuestionPaletteItem,
  QuestionStatus,
  SkeletonLoaderComponent,
  StudyIcon,
} from '../../shared/components/ui';
import { AnswerOptions } from './answer-options';
import { QuestionPrompt } from './question-prompt';
import { StudyText } from './study-text';

interface QuestionDiagram {
  ref: string;
  description?: string;
  page?: number;
}

interface MockQuestion {
  id: string;
  subject: string;
  prompt: string;
  passageText?: string;
  options: { label: string; text: string }[];
  diagrams?: QuestionDiagram[];
  diagramRef?: string;
  diagramDescription?: string;
}

interface AttemptResponse {
  success: boolean;
  data: {
    attemptId: string;
    testId: string;
    title: string;
    remainingSeconds: number;
    expiresAt: number;
    serverTime: number;
    status: string;
    questions: MockQuestion[];
    answers: { questionId: string; selectedOptionIndex?: number; isSkipped?: boolean }[];
  };
}

@Component({
  selector: 'app-mock-test',
  standalone: true,
  imports: [
    QuestionNavPaletteComponent, ProgressBarComponent, SkeletonLoaderComponent,
    StudyIcon, QuestionPrompt, StudyText, AnswerOptions,
  ],
  templateUrl: './mock-test.html',
  styleUrl: './mock-test.css',
})
export class MockTest implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly mockTest = inject(ActiveMockTestService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly page = inject(ElementRef<HTMLElement>);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('questionHeading');
  private readonly palette = viewChild(QuestionNavPaletteComponent);
  private attemptId = '';
  private testId = '';
  private deadline = 0;
  private attemptVersion = 0;
  private timerHandle: ReturnType<typeof setInterval> | null = null;

  readonly title = signal('Mock test');
  readonly loadedQuestions = signal<MockQuestion[]>([]);
  readonly currentIndex = signal(0);
  readonly largeText = signal(false);
  readonly answers = signal<Record<string, string>>({});
  readonly submitted = signal<Set<string>>(new Set());
  readonly marked = signal<Set<string>>(new Set());
  readonly failedImages = signal<Set<string>>(new Set());
  readonly isLoadingQuestion = signal(true);
  readonly isSubmitting = signal(false);
  readonly isConfirmingEnd = signal(false);
  readonly isComplete = signal(false);
  readonly error = signal('');
  readonly feedback = signal<'idle' | 'saved' | 'marked'>('idle');
  readonly remainingSeconds = signal(0);

  readonly currentQuestion = computed(() => this.loadedQuestions()[this.currentIndex()]);
  readonly isLastQuestion = computed(() => this.currentIndex() === this.loadedQuestions().length - 1);
  readonly subjects = computed(() => [...new Set(this.loadedQuestions().map((q) => q.subject))].join(', '));
  readonly answeredCount = computed(() => this.submitted().size);
  readonly progressPercent = computed(() => this.loadedQuestions().length
    ? Math.round((this.answeredCount() / this.loadedQuestions().length) * 100) : 0);
  readonly paletteQuestions = computed<QuestionPaletteItem[]>(() =>
    this.loadedQuestions().map((question, index) => ({
      id: question.id,
      index: index + 1,
      status: this.questionStatus(question.id),
    })),
  );

  ngOnInit(): void {
    this.route.queryParamMap.pipe(
      map((params) => params.get('attemptId') || ''),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((attemptId) => {
      // Angular can reuse this component when the query changes. Drop the old timer and view state.
      this.stopTimer();
      this.attemptVersion += 1;
      this.attemptId = attemptId;
      this.testId = '';
      this.title.set('Mock test');
      this.loadedQuestions.set([]);
      this.answers.set({});
      this.submitted.set(new Set());
      this.marked.set(new Set());
      this.failedImages.set(new Set());
      this.currentIndex.set(0);
      this.remainingSeconds.set(0);
      this.isSubmitting.set(false);
      this.isConfirmingEnd.set(false);
      this.isComplete.set(false);
      this.feedback.set('idle');
      void this.loadAttempt();
    });
  }

  ngOnDestroy(): void {
    this.stopTimer();
  }

  async loadAttempt(): Promise<void> {
    if (!this.attemptId) {
      this.error.set('Open an attempt from the mock-test generator to load your questions.');
      this.isLoadingQuestion.set(false);
      return;
    }
    const version = this.attemptVersion;
    this.isLoadingQuestion.set(true);
    this.error.set('');
    try {
      const response = await firstValueFrom(this.http.get<AttemptResponse>(
        `${BASE_BACKEND_URL}/api/test/attempts/${encodeURIComponent(this.attemptId)}/questions`,
      ));
      if (!this.isCurrentAttempt(version)) return;
      const attempt = response.data;
      this.testId = attempt.testId;
      this.title.set(attempt.title || 'Mock test');
      this.loadedQuestions.set(attempt.questions);
      const answers: Record<string, string> = {};
      for (const saved of attempt.answers || []) {
        const question = attempt.questions.find((q) => q.id === saved.questionId);
        const option = saved.selectedOptionIndex == null ? undefined
          : question?.options[saved.selectedOptionIndex];
        if (option && !saved.isSkipped) answers[saved.questionId] = option.label;
      }
      this.answers.set(answers);
      this.submitted.set(new Set(Object.keys(answers)));
      const firstUnanswered = attempt.questions.findIndex((question) => !answers[question.id]);
      if (firstUnanswered >= 0) this.currentIndex.set(firstUnanswered);
      this.remainingSeconds.set(attempt.remainingSeconds);
      this.isComplete.set(attempt.status !== 'in-progress');
      this.showQuestionStart();
      this.stopTimer();
      if (!this.isComplete()) {
        this.deadline = Date.now() + attempt.expiresAt - attempt.serverTime;
        this.timerHandle = setInterval(() => {
          this.remainingSeconds.set(Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000)));
          if (!this.remainingSeconds() && !this.isSubmitting()) {
            this.stopTimer();
            void this.finishAttempt();
          }
        }, 1000);
      }
    } catch (error) {
      if (!this.isCurrentAttempt(version)) return;
      this.error.set(this.errorMessage(error, 'Unable to load this test. Please try again.'));
    } finally {
      if (this.isCurrentAttempt(version)) this.isLoadingQuestion.set(false);
    }
  }

  formatTime(totalSeconds: number): string {
    return [Math.floor(totalSeconds / 3600), Math.floor((totalSeconds % 3600) / 60), totalSeconds % 60]
      .map((part) => String(part).padStart(2, '0')).join(':');
  }

  selectAnswer(option: string): void {
    const question = this.currentQuestion();
    if (!question || this.submitted().has(question.id) || this.isSubmitting()
      || !this.remainingSeconds() || this.questionHasImageError(question)) return;
    this.answers.update((answers) => ({ ...answers, [question.id]: option }));
    this.feedback.set('idle');
  }

  toggleMark(): void {
    const id = this.currentQuestion()?.id;
    if (!id) return;
    this.marked.update((marked) => {
      const next = new Set(marked);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
    this.feedback.set(this.marked().has(id) ? 'marked' : 'idle');
  }

  goToQuestion(index: number): void {
    if (index < 0 || index >= this.loadedQuestions().length || this.isSubmitting()) return;
    this.currentIndex.set(index);
    this.feedback.set('idle');
    this.error.set('');
    this.showQuestionStart();
  }

  showPalette(): void {
    this.palette()?.focusCurrent();
  }

  private showQuestionStart(): void {
    // The layout owns the scroll container. Wait for Angular to replace the long
    // previous question, then bring the new heading into view for keyboard users too.
    afterNextRender(() => {
      this.page.nativeElement.scrollIntoView?.({ block: 'start' });
      this.heading()?.nativeElement.focus({ preventScroll: true });
    }, { injector: this.injector });
  }

  async submitAndContinue(): Promise<void> {
    const question = this.currentQuestion();
    if (!question || this.isSubmitting() || !this.answers()[question.id]
      || !this.remainingSeconds() || this.questionHasImageError(question)) return;
    const version = this.attemptVersion;
    this.isSubmitting.set(true);
    this.error.set('');
    try {
      const alreadySaved = this.submitted().has(question.id);
      if (!alreadySaved) {
        await firstValueFrom(this.http.patch(
          `${BASE_BACKEND_URL}/api/test/submit-answer/${encodeURIComponent(this.attemptId)}`,
          { testId: this.testId, questionId: question.id, answer: this.answers()[question.id] },
        ));
        if (!this.isCurrentAttempt(version)) return;
        this.submitted.update((submitted) => new Set(submitted).add(question.id));
      }
      this.feedback.set(alreadySaved ? 'idle' : 'saved');
      if (!this.isLastQuestion()) {
        this.currentIndex.update((index) => index + 1);
        this.showQuestionStart();
      }
    } catch (error) {
      if (!this.isCurrentAttempt(version)) return;
      if (error instanceof HttpErrorResponse && error.status === 409) {
        await this.loadAttempt();
        return;
      }
      this.error.set(this.errorMessage(error, 'Your answer could not be saved. Please try again.'));
    } finally {
      if (this.isCurrentAttempt(version)) this.isSubmitting.set(false);
    }
  }

  async requestFinish(): Promise<void> {
    if (this.isConfirmingEnd() || this.isSubmitting() || this.isComplete()) return;
    const version = this.attemptVersion;
    this.isConfirmingEnd.set(true);
    try {
      if (await this.mockTest.confirmEnd(this.answeredCount(), this.loadedQuestions().length)
        && this.isCurrentAttempt(version)) {
        await this.finishAttempt();
      }
    } catch {
      if (this.isCurrentAttempt(version)) this.error.set('Unable to open the confirmation. Please try again.');
    } finally {
      if (this.isCurrentAttempt(version)) this.isConfirmingEnd.set(false);
    }
  }

  async finishAttempt(): Promise<void> {
    if (this.isSubmitting() || this.isComplete() || !this.testId) return;
    const version = this.attemptVersion;
    this.isSubmitting.set(true);
    this.error.set('');
    try {
      await this.mockTest.complete(this.attemptId);
      if (!this.isCurrentAttempt(version)) return;
      this.isComplete.set(true);
      this.showQuestionStart();
      this.remainingSeconds.set(0);
      this.stopTimer();
    } catch (error) {
      if (this.isCurrentAttempt(version)) {
        this.error.set(this.errorMessage(error, 'Unable to finish your test. Please try again.'));
      }
    } finally {
      if (this.isCurrentAttempt(version)) this.isSubmitting.set(false);
    }
  }

  private isCurrentAttempt(version: number): boolean {
    return !this.destroyRef.destroyed && this.attemptVersion === version;
  }

  diagramsFor(question: MockQuestion): QuestionDiagram[] {
    if (question.diagrams?.length) return question.diagrams;
    return question.diagramRef
      ? [{ ref: question.diagramRef, description: question.diagramDescription }] : [];
  }

  diagramUrl(ref: string): string {
    // The scraper only writes images served by our own API; do not load arbitrary URLs.
    return ref.startsWith('/media/pyq/') ? `${BASE_BACKEND_URL}${ref}` : '';
  }

  onDiagramError(ref: string): void {
    this.failedImages.update((images) => new Set(images).add(ref));
  }

  retryDiagram(ref: string): void {
    this.failedImages.update((images) => {
      const retry = new Set(images);
      retry.delete(ref);
      return retry;
    });
  }

  questionHasImageError(question: MockQuestion): boolean {
    return this.diagramsFor(question).some((diagram) =>
      this.failedImages().has(diagram.ref) || !this.diagramUrl(diagram.ref));
  }

  private questionStatus(id: string): QuestionStatus {
    const answered = this.submitted().has(id);
    const marked = this.marked().has(id);
    if (answered && marked) return 'marked-answered';
    if (marked) return 'marked';
    return answered ? 'answered' : 'unanswered';
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof HttpErrorResponse && typeof error.error?.message === 'string'
      ? error.error.message : fallback;
  }

  private stopTimer(): void {
    if (this.timerHandle) clearInterval(this.timerHandle);
    this.timerHandle = null;
  }

  previousQuestion(): void {
    this.goToQuestion(this.currentIndex() - 1);
  }

  reviewTest(): void {
    void this.router.navigate(['/student/mock-test/result', this.attemptId]);
  }

  exitTest(): void {
    void this.router.navigate(['/student/mock-test']);
  }
}
