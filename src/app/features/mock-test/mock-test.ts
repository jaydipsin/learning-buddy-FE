import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender, Component, computed, DestroyRef, ElementRef, inject, Injector,
  OnDestroy, OnInit, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { distinctUntilChanged, firstValueFrom, map, timeout } from 'rxjs';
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
import { AttemptDiagram } from './attempt-diagram';
import { QuestionPrompt } from './question-prompt';
import { TestReady } from './test-ready';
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

interface AnswerReceipt {
  questionId: string;
  selectedOptionIndex?: number | null;
  isSkipped?: boolean;
  markedForReview?: boolean;
  revision?: number;
}
interface DesiredAnswer {
  answer: string | null;
  markedForReview: boolean;
}
interface AnswerSave extends DesiredAnswer {
  testId: string;
  questionId: string;
  expectedRevision: number;
}
interface AttemptResponse {
  success: boolean;
  data: {
    attemptId: string;
    testId: string;
    title: string;
    remainingSeconds: number;
    expiresAt: number | null;
    serverTime: number;
    status: 'ready' | 'in-progress' | 'completed' | 'expired' | 'abandoned';
    courseId: string;
    questionCount: number;
    durationSeconds: number;
    maximumMarks: number;
    correctMarks?: number;
    negativeMarks?: number;
    questions: MockQuestion[];
    answers: AnswerReceipt[];
  };
}

@Component({
  selector: 'app-mock-test',
  standalone: true,
  imports: [
    QuestionNavPaletteComponent, ProgressBarComponent, SkeletonLoaderComponent,
    StudyIcon, QuestionPrompt, StudyText, AnswerOptions, AttemptDiagram, TestReady,
  ],
  templateUrl: './mock-test.html',
  styleUrl: './mock-test.css',
  host: {
    '(document:visibilitychange)': 'onVisibility()',
    '(window:beforeunload)': 'beforeUnload($event)',
    '(window:online)': 'retryUnsaved()',
  },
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
  protected attemptId = '';
  private testId = '';
  private deadline = 0;
  private attemptVersion = 0;
  private loadVersion = 0;
  private timerHandle: ReturnType<typeof setInterval> | null = null;
  private readonly revisions = new Map<string, number>();
  private readonly pendingSaves = new Map<string, { payload: AnswerSave; conflict: boolean }>();
  private readonly saves = new Map<string, Promise<void>>();
  readonly saveErrors = signal<Record<string, string>>({});
  readonly saving = signal<Set<string>>(new Set());
  readonly unsavedCount = computed(() => Object.keys(this.saveErrors()).length);
  readonly status = signal<AttemptResponse['data']['status'] | null>(null);
  readonly readyDetails = signal<AttemptResponse['data'] | null>(null);

  readonly title = signal('Mock test');
  readonly loadedQuestions = signal<MockQuestion[]>([]);
  readonly currentIndex = signal(0);
  readonly largeText = signal(false);
  readonly answers = signal<Record<string, string>>({});
  readonly submitted = signal<Set<string>>(new Set());
  readonly marked = signal<Set<string>>(new Set());
  readonly availableImages = signal<Set<string>>(new Set());
  readonly isLoadingQuestion = signal(true);
  readonly isSubmitting = signal(false);
  readonly isConfirmingEnd = signal(false);
  readonly isComplete = signal(false);
  readonly error = signal('');
  readonly remainingSeconds = signal(0);
  readonly durationSeconds = signal(0);
  readonly timerWarningThreshold = computed(() => this.durationSeconds() > 600 ? 300 : 60);
  readonly timerWarning = computed(() => this.remainingSeconds() > 0 &&
    this.remainingSeconds() <= this.timerWarningThreshold());

  readonly currentQuestion = computed(() => this.loadedQuestions()[this.currentIndex()]);
  readonly isLastQuestion = computed(() => this.currentIndex() === this.loadedQuestions().length - 1);
  readonly subjects = computed(() => [...new Set(this.loadedQuestions().map((q) => q.subject))].join(', '));
  readonly subjectGroups = computed(() => [...new Set(this.loadedQuestions().map(q => q.subject))]
    .map(subject => ({ subject, index: this.loadedQuestions().findIndex(q => q.subject === subject) })));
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
      this.availableImages.set(new Set());
      this.currentIndex.set(0);
      this.remainingSeconds.set(0);
      this.isSubmitting.set(false);
      this.isConfirmingEnd.set(false);
      this.isComplete.set(false);
      this.status.set(null);
      this.readyDetails.set(null);
      this.revisions.clear();
      this.pendingSaves.clear();
      this.saves.clear();
      this.saving.set(new Set());
      this.saveErrors.set({});
      void this.loadAttempt();
    });
  }

  ngOnDestroy(): void {
    this.stopTimer();
  }

  async loadAttempt(): Promise<void> {
    if (this.isComplete()) return;
    if (!this.attemptId) {
      this.error.set('Open an attempt from the mock-test generator to load your questions.');
      this.isLoadingQuestion.set(false);
      return;
    }
    const version = this.attemptVersion;
    const load = ++this.loadVersion;
    this.isLoadingQuestion.set(true);
    this.error.set('');
    try {
      const response = await firstValueFrom(this.http.get<AttemptResponse>(
        `${BASE_BACKEND_URL}/api/test/attempts/${encodeURIComponent(this.attemptId)}/questions`,
      ).pipe(timeout(10000)));
      if (!this.isCurrentAttempt(version) || load !== this.loadVersion) return;
      this.applyAttempt(response.data);
    } catch (error) {
      if (!this.isCurrentAttempt(version) || load !== this.loadVersion) return;
      this.error.set(this.errorMessage(error, 'Unable to load this test. Please try again.'));
    } finally {
      if (this.isCurrentAttempt(version) && load === this.loadVersion) this.isLoadingQuestion.set(false);
    }
  }

  private applyAttempt(attempt: AttemptResponse['data']): void {
    if (!this.transitionStatus(attempt.status)) return;
    this.testId = attempt.testId;
    this.title.set(attempt.title || 'Mock test');
    this.durationSeconds.set(attempt.durationSeconds ?? attempt.remainingSeconds);
    this.readyDetails.set(attempt.status === 'ready' ? attempt : null);
    const firstLoad = this.loadedQuestions().length === 0;
    this.loadedQuestions.set(attempt.questions);
    this.revisions.clear();
    this.answers.set({});
    this.marked.set(new Set());
    this.submitted.set(new Set());
    for (const receipt of attempt.answers ?? []) this.applyReceipt(receipt, true);
    if (firstLoad) {
      const first = attempt.questions.findIndex(q => !this.answers()[q.id]);
      this.currentIndex.set(Math.max(0, first));
    }
    if (attempt.status === 'in-progress') this.anchorTimer(attempt);
    else {
      this.stopTimer();
      this.remainingSeconds.set(attempt.status === 'ready' ? attempt.remainingSeconds : 0);
    }
    this.showQuestionStart();
  }

  private transitionStatus(status: AttemptResponse['data']['status']): boolean {
    if (this.isComplete() || (this.status() === 'in-progress' && status === 'ready')) return false;
    this.status.set(status);
    if (status === 'completed' || status === 'expired' || status === 'abandoned') {
      this.isComplete.set(true);
      this.loadVersion += 1;
      this.isLoadingQuestion.set(false);
      this.readyDetails.set(null);
      this.remainingSeconds.set(0);
      this.pendingSaves.clear();
      this.stopTimer();
    }
    return true;
  }

  private anchorTimer(attempt: AttemptResponse['data']): void {
    this.stopTimer();
    this.deadline = performance.now() + Math.max(0, (attempt.expiresAt ?? attempt.serverTime) - attempt.serverTime);
    this.timerHandle = setInterval(() => this.tickTimer(), 1000);
    this.tickTimer();
  }

  private tickTimer(): void {
    this.remainingSeconds.set(Math.max(0, Math.ceil((this.deadline - performance.now()) / 1000)));
    if (!this.remainingSeconds() && !this.isSubmitting()) {
      this.stopTimer();
      void this.finishAttempt(true);
    }
  }

  async startAttempt(): Promise<void> {
    if (this.status() !== 'ready' || this.isSubmitting()) return;
    const version = this.attemptVersion;
    this.loadVersion += 1;
    this.isLoadingQuestion.set(false);
    this.isSubmitting.set(true);
    this.error.set('');
    try {
      const { data } = await firstValueFrom(this.http.post<AttemptResponse>(
        `${BASE_BACKEND_URL}/api/test/attempts/${encodeURIComponent(this.attemptId)}/start`, {},
      ).pipe(timeout(10000)));
      if (this.isCurrentAttempt(version)) {
        this.applyAttempt(data);
        void this.mockTest.refresh();
      }
    } catch (error) {
      if (!this.isCurrentAttempt(version)) return;
      if (error instanceof HttpErrorResponse && error.status === 409) {
        await this.loadAttempt();
        if (this.isCurrentAttempt(version)) void this.mockTest.refresh();
      } else {
        this.error.set(this.errorMessage(error, 'Could not start the test. Try again.'));
      }
    } finally {
      if (this.isCurrentAttempt(version)) this.isSubmitting.set(false);
    }
  }

  private desired(id: string): DesiredAnswer {
    return { answer: this.answers()[id] ?? null, markedForReview: this.marked().has(id) };
  }

  private applyReceipt(receipt: AnswerReceipt, updateDesired: boolean): void {
    const id = receipt.questionId;
    const option = receipt.selectedOptionIndex == null || receipt.isSkipped ? undefined
      : this.loadedQuestions().find(q => q.id === id)?.options[receipt.selectedOptionIndex];
    this.revisions.set(id, receipt.revision ?? 0);
    this.submitted.update(set => {
      const next = new Set(set);
      option ? next.add(id) : next.delete(id);
      return next;
    });
    if (updateDesired) {
      this.answers.update(answers => {
        const next = { ...answers };
        option ? next[id] = option.label : delete next[id];
        return next;
      });
      this.marked.update(set => {
        const next = new Set(set);
        receipt.markedForReview ? next.add(id) : next.delete(id);
        return next;
      });
    }
  }

  formatTime(totalSeconds: number): string {
    return [Math.floor(totalSeconds / 3600), Math.floor((totalSeconds % 3600) / 60), totalSeconds % 60]
      .map((part) => String(part).padStart(2, '0')).join(':');
  }

  selectAnswer(option: string): void {
    const question = this.currentQuestion();
    if (!question || this.isSubmitting()
      || !this.remainingSeconds() || this.questionHasImageError(question)) return;
    this.answers.update((answers) => ({ ...answers, [question.id]: option }));
    this.queueSave(question.id);
  }

  clearAnswer(): void {
    const question = this.currentQuestion();
    if (!question || this.isSubmitting() || !this.remainingSeconds()) return;
    this.answers.update(answers => {
      const next = { ...answers };
      delete next[question.id];
      return next;
    });
    this.queueSave(question.id);
  }

  toggleMark(): void {
    const id = this.currentQuestion()?.id;
    if (!id || this.isSubmitting() || !this.remainingSeconds()) return;
    this.marked.update((marked) => {
      const next = new Set(marked);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
    this.queueSave(id);
  }

  goToQuestion(index: number): void {
    if (index < 0 || index >= this.loadedQuestions().length || this.isSubmitting()) return;
    this.currentIndex.set(index);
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

  queueSave(id: string): void {
    if (this.saves.has(id) || this.status() !== 'in-progress' || !this.remainingSeconds()) return;
    this.saveErrors.update(errors => {
      const next = { ...errors };
      delete next[id];
      return next;
    });
    const version = this.attemptVersion;
    this.saving.update(set => new Set(set).add(id));
    const work = this.saveLatest(id, version).finally(() => {
      if (!this.isCurrentAttempt(version)) return;
      this.saves.delete(id);
      this.saving.update(set => {
        const next = new Set(set);
        next.delete(id);
        return next;
      });
    });
    this.saves.set(id, work);
  }

  private async saveLatest(id: string, version: number): Promise<void> {
    while (this.isCurrentAttempt(version) && this.status() === 'in-progress' && this.remainingSeconds()) {
      // A failed response may hide a successful write. Retry the exact original
      // revision and state before sending any newer edits for this question.
      const pending = this.pendingSaves.get(id) ?? {
        payload: { testId: this.testId, questionId: id, ...this.desired(id), expectedRevision: this.revisions.get(id) ?? 0 },
        conflict: false,
      };
      this.pendingSaves.set(id, pending);
      if (pending.conflict) {
        await this.resolveConflict(id, version);
        return;
      }
      try {
        const { data } = await firstValueFrom(this.http.patch<{ data: AnswerReceipt }>(
          `${BASE_BACKEND_URL}/api/test/submit-answer/${encodeURIComponent(this.attemptId)}`,
          pending.payload,
        ).pipe(timeout(10000)));
        if (!this.isCurrentAttempt(version) || this.isComplete()) return;
        this.pendingSaves.delete(id);
        this.applyReceipt(data, false);
        const latest = this.desired(id);
        if (pending.payload.answer === latest.answer && pending.payload.markedForReview === latest.markedForReview) return;
      } catch (error) {
        if (!this.isCurrentAttempt(version) || this.isComplete()) return;
        if (error instanceof HttpErrorResponse && error.status === 409) {
          pending.conflict = true;
          await this.resolveConflict(id, version);
        } else {
          this.saveErrors.update(errors => ({ ...errors, [id]: 'Could not save. Retry to keep your changes.' }));
        }
        return;
      }
    }
  }

  private async resolveConflict(id: string, version: number): Promise<void> {
    try {
      const { data } = await firstValueFrom(this.http.get<AttemptResponse>(
        `${BASE_BACKEND_URL}/api/test/attempts/${encodeURIComponent(this.attemptId)}/questions`,
      ).pipe(timeout(10000)));
      if (!this.isCurrentAttempt(version) || this.isComplete()) return;
      if (data.status !== 'in-progress') {
        if (data.status === 'ready') throw new Error('Attempt is already running.');
        if (this.transitionStatus(data.status)) this.showQuestionStart();
        return;
      }
      this.pendingSaves.delete(id);
      this.applyReceipt(data.answers.find(a => a.questionId === id) ?? { questionId: id }, true);
      this.error.set('This answer changed in another session. The saved version is restored. Choose again if needed.');
      this.anchorTimer(data);
    } catch {
      if (this.isCurrentAttempt(version) && !this.isComplete()) {
        this.saveErrors.update(errors => ({ ...errors, [id]: 'Could not check the saved answer. Retry to reconcile.' }));
      }
    }
  }

  onVisibility(): void {
    if (document.hidden || this.status() !== 'in-progress') return;
    this.tickTimer();
    if (!this.saves.size && !Object.keys(this.saveErrors()).length && !this.isSubmitting() && this.remainingSeconds()) {
      void this.loadAttempt();
    }
  }

  retryUnsaved(): void {
    if (this.status() === 'in-progress' && this.remainingSeconds()) {
      for (const id of Object.keys(this.saveErrors())) this.queueSave(id);
    }
  }

  beforeUnload(event: BeforeUnloadEvent): void {
    if (this.status() === 'in-progress') {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  async requestFinish(): Promise<void> {
    if (this.isConfirmingEnd() || this.isSubmitting() || this.isComplete()) return;
    const version = this.attemptVersion;
    this.isConfirmingEnd.set(true);
    try {
      await Promise.all(this.saves.values());
      if (Object.keys(this.saveErrors()).length && this.remainingSeconds() && this.status() !== 'ready') {
        this.error.set('Some changes have not been saved. Retry them before finishing.');
        return;
      }
      if (await this.mockTest.confirmEnd(this.answeredCount(), this.loadedQuestions().length, this.status() === 'ready')
        && this.isCurrentAttempt(version)) {
        await this.finishAttempt();
      }
    } catch {
      if (this.isCurrentAttempt(version)) this.error.set('Unable to open the confirmation. Please try again.');
    } finally {
      if (this.isCurrentAttempt(version)) this.isConfirmingEnd.set(false);
    }
  }

  async finishAttempt(expired = false): Promise<void> {
    if (this.isSubmitting() || this.isComplete() || !this.testId) return;
    const version = this.attemptVersion;
    this.isSubmitting.set(true);
    this.error.set('');
    try {
      if (!expired) {
        await Promise.all(this.saves.values());
        if (Object.keys(this.saveErrors()).length && this.status() !== 'ready') {
          this.error.set('Some changes have not been saved. Retry them before finishing.');
          return;
        }
      }
      const status = await this.mockTest.complete(this.attemptId);
      if (!this.isCurrentAttempt(version)) return;
      if (this.transitionStatus(status)) this.showQuestionStart();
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

  setDiagramAvailability(ref: string, available: boolean): void {
    this.availableImages.update((images) => {
      const next = new Set(images);
      available ? next.add(ref) : next.delete(ref);
      return next;
    });
  }

  questionHasImageError(question: MockQuestion): boolean {
    return this.diagramsFor(question).some((diagram) => !this.availableImages().has(diagram.ref));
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

  async confirmNavigation(): Promise<boolean> {
    if (this.status() === 'in-progress') {
      if (!await this.mockTest.confirmLeave()) return false;
      await Promise.all(this.saves.values());
      if (Object.keys(this.saveErrors()).length && this.remainingSeconds()) {
        this.error.set('Some changes are unsaved. Retry before leaving.');
        return false;
      }
    }
    return true;
  }

  exitTest(): void {
    void this.router.navigate(['/student/mock-test']);
  }
}
