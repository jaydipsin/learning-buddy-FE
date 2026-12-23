import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { appStore } from '../../core/store/app.store';
import { ActiveMockTestService } from '../../core/services/active-mock-test.service';
import {
  activeCourseId, availableBenchmarks, availableSubject, QuestionInventoryService,
} from '../../core/services/question-inventory.service';
import {
  MockTestGenerationJob, MockTestGenerationPayload, MockTestGenerationService,
} from './services/mock-test-generation.service';
import {
  BadgeComponent, ChipSelectComponent, ChipOption, EmptyStateComponent,
  ProgressBarComponent, SkeletonLoaderComponent,
} from '../../shared/components/ui';

type TestType = 'quick' | 'full' | 'pyq' | 'subject' | 'mistakes';

@Component({
  selector: 'app-generate-mocktest',
  standalone: true,
  imports: [CommonModule, BadgeComponent, ChipSelectComponent, EmptyStateComponent,
    ProgressBarComponent, SkeletonLoaderComponent],
  templateUrl: './generate-mocktest.html',
  styleUrl: './generate-mocktest.css',
})
export class GenerateMockTest {
  private readonly toastr = inject(ToastrService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly mockTestGeneration = inject(MockTestGenerationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly questionInventory = inject(QuestionInventoryService);
  readonly activeMockTest = inject(ActiveMockTestService);
  readonly store = inject(appStore);

  readonly courses = computed(() => this.store.appData()?.userDetails?.course ?? []);
  readonly selectedCourseId = signal<string | null>(null);
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  readonly courseId = computed(() => {
    const requested = this.selectedCourseId() ?? this.queryParams().get('courseId');
    return this.courses().find(course => course.id === requested)?.id ??
      activeCourseId(this.store.appData()?.userDetails);
  });
  readonly sourceAttemptId = computed(() => this.selectedCourseId() ? null : this.queryParams().get('sourceAttemptId'));
  readonly inventoryResource = rxResource({
    params: () => this.courseId() ? { courseId: this.courseId()!, sourceAttemptId: this.sourceAttemptId() } : undefined,
    stream: ({ params }) => this.questionInventory.getConfiguration(params.courseId, params.sourceAttemptId ?? undefined),
  });
  readonly inventory = computed(() => {
    if (this.inventoryResource.isLoading() || !this.inventoryResource.hasValue()) return undefined;
    const data = this.inventoryResource.value();
    return data.courseId === this.courseId() ? data : undefined;
  });

  readonly testType = signal<TestType | null>(null);
  readonly selectedYears = signal<number[]>([]);
  readonly selectedSubjects = signal<string[]>([]);
  readonly requestedCount = signal<number | null>(null);
  readonly selectionNotice = signal('');

  readonly fullPapers = computed(() => availableBenchmarks(this.inventory()));
  readonly selectedPaper = signal<string | null>(null);
  readonly fullPaper = computed(() => this.fullPapers().find(paper => paper.benchmarkPaper === this.selectedPaper()) ?? this.fullPapers()[0]);
  readonly yearChipOptions = computed<ChipOption[]>(() => (this.inventory()?.years ?? [])
    .filter((year) => year.availableQuestions > 0)
    .sort((a, b) => b.year - a.year)
    .map((year) => ({ id: year.year, label: String(year.year) })));
  readonly subjectChipOptions = computed<ChipOption[]>(() => (this.inventory()?.subjects ?? [])
    .filter((subject) => subject.availableQuestions > 0)
    .map((subject) => ({ id: subject.name, label: subject.name })));
  readonly modeOptions = computed<ChipOption[]>(() => {
    const options: ChipOption[] = [];
    if (this.inventory()?.availableQuestions) options.push({ id: 'quick', label: 'Quick practice' });
    if (this.subjectChipOptions().length) options.push({ id: 'subject', label: 'Subject practice' });
    if (this.yearChipOptions().length) options.push({ id: 'pyq', label: 'Previous-year practice' });
    if (this.fullPaper()) options.push({ id: 'full', label: 'Full exam simulation' });
    if (this.inventory()?.mistakePractice?.availableQuestions) options.push({ id: 'mistakes', label: 'Practise my mistakes' });
    return options;
  });
  readonly filteredCount = computed(() => {
    const inventory = this.inventory();
    if (!inventory) return 0;
    if (this.testType() === 'full') return this.fullPaper()?.availableQuestions ?? 0;
    if (this.testType() === 'quick') return inventory.availableQuestions;
    if (this.testType() === 'mistakes') return inventory.mistakePractice?.availableQuestions ?? 0;
    const count = this.testType() === 'pyq'
      ? inventory.years.filter((year) => this.selectedYears().includes(year.year))
        .reduce((total, year) => total + year.availableQuestions, 0)
      : this.testType() === 'subject'
        ? inventory.subjects.filter((subject) => this.selectedSubjects().includes(subject.name))
          .reduce((total, subject) => total + subject.availableQuestions, 0)
        : 0;
    return Math.min(inventory.availableQuestions, count);
  });
  readonly maxQuestionCount = computed(() => this.testType() === 'full'
    ? this.filteredCount()
    : Math.min(this.inventory()?.maxPracticeQuestions ?? this.inventory()?.defaultQuestionCount ?? 0, this.filteredCount()));
  readonly countValid = computed(() => {
    const count = this.requestedCount();
    return count !== null && Number.isInteger(count) && count >= 1 && count <= this.maxQuestionCount();
  });
  readonly totalQuestions = computed(() => this.testType() === 'full'
    ? this.maxQuestionCount() : this.countValid() ? this.requestedCount()! : 0);
  readonly durationSeconds = computed(() => {
    const inventory = this.inventory();
    if (!inventory || !this.totalQuestions()) return 0;
    if (this.testType() === 'full') return this.fullPaper()?.durationSeconds ?? 0;
    return Math.ceil(inventory.defaultDurationSeconds * this.totalQuestions() / inventory.defaultQuestionCount);
  });
  readonly durationLabel = computed(() => {
    const seconds = this.durationSeconds();
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return [minutes ? `${minutes} min` : '', remainder ? `${remainder} sec` : ''].filter(Boolean).join(' ');
  });
  readonly correctMarks = computed(() => (this.testType() === 'full' ? this.fullPaper()?.correctMarks : undefined) ?? this.inventory()?.correctMarks ?? 0);
  readonly negativeMarks = computed(() => (this.testType() === 'full' ? this.fullPaper()?.negativeMarks : undefined) ?? this.inventory()?.negativeMarks ?? 0);
  readonly maxMarks = computed(() => (this.testType() === 'full' ? this.fullPaper()?.maximumMarks : undefined) ?? this.totalQuestions() * this.correctMarks());
  readonly isLaunching = signal(false);
  readonly recoveryError = signal('');
  readonly launchProgress = signal(0);
  readonly canLaunch = computed(() => !!this.inventory() && this.modeOptions().some((option) => option.id === this.testType())
    && this.totalQuestions() > 0 && Number.isFinite(this.durationSeconds()) && this.durationSeconds() > 0
    && !this.isLaunching() && !this.recoveryError());

  constructor() {
    // Recover only once the authenticated profile exists.
    effect(() => {
      const user = this.store.appData()?.userDetails?.id;
      if (user) untracked(() => void this.recoverGeneration());
    });
    effect(() => {
      const data = this.inventory();
      const params = this.queryParams();
      untracked(() => {
        // Every course or refreshed inventory gets a fresh, valid selection.
        this.testType.set(null);
        this.selectedYears.set([]);
        this.selectedSubjects.set([]);
        this.requestedCount.set(null);
        this.selectedPaper.set(null);
        this.selectionNotice.set('');
        if (!data) return;

        const fallback = this.modeOptions()[0];
        if (data.mistakePractice?.availableQuestions) {
          this.onTestTypeChange('mistakes');
          return;
        }
        if (this.sourceAttemptId()) this.selectionNotice.set('There are no available missed questions to practise from that test.');
        const requestedPaper = params.get('paper');
        const requestedSubject = params.get('subject');
        if (requestedPaper) {
          if (this.fullPapers().some(paper => requestedPaper === paper.benchmarkPaper)) {
            this.selectedPaper.set(requestedPaper);
            this.onTestTypeChange('full');
            return;
          }
          this.selectionNotice.set('That full paper is currently unavailable. Choose an available practice format.');
        } else if (requestedSubject) {
          const subject = availableSubject(data, requestedSubject);
          if (subject) {
            this.testType.set('subject');
            this.selectedSubjects.set([subject.name]);
            this.resetQuestionCount();
            return;
          }
          this.selectionNotice.set('That subject has no available questions in this course. Choose an available subject or year.');
        }
        if (fallback) this.onTestTypeChange(fallback.id as TestType, false);
      });
    });
  }

  onTestTypeChange(type: TestType, clearNotice = true): void {
    if (!this.modeOptions().some((option) => option.id === type)) return;
    this.testType.set(type);
    if (clearNotice) this.selectionNotice.set('');
    this.selectedYears.set(type === 'pyq' ? [this.yearChipOptions()[0].id as number] : []);
    this.selectedSubjects.set(type === 'subject' ? [String(this.subjectChipOptions()[0].id)] : []);
    this.resetQuestionCount();
  }

  onModeSelectionChange(ids: (string | number)[]): void {
    this.onTestTypeChange(ids[0] as TestType);
  }

  onYearSelectionChange(ids: (string | number)[]): void {
    if (this.testType() !== 'pyq') return;
    this.selectedYears.set(this.yearChipOptions().filter((option) => ids.includes(option.id)).map((option) => Number(option.id)));
    this.selectionNotice.set('');
    this.clampQuestionCount();
  }

  onSubjectSelectionChange(ids: (string | number)[]): void {
    if (this.testType() !== 'subject') return;
    this.selectedSubjects.set(this.subjectChipOptions().filter((option) => ids.includes(option.id)).map((option) => String(option.id)));
    this.selectionNotice.set('');
    this.clampQuestionCount();
  }

  onQuestionCountChange(event: Event): void {
    const value = (event.target as HTMLInputElement).valueAsNumber;
    this.requestedCount.set(Number.isFinite(value) ? value : null);
  }

  private resetQuestionCount(): void {
    this.requestedCount.set(Math.min(10, this.maxQuestionCount()) || null);
  }

  private clampQuestionCount(): void {
    if (!this.countValid()) this.resetQuestionCount();
  }

  startMockTest(): void {
    const ongoing = this.activeMockTest.activeAttempt();
    if (ongoing) {
      this.activeMockTest.resume(ongoing.attemptId);
      return;
    }
    if (!this.canLaunch()) return;

    const testType = this.testType()!;
    const mode = testType === 'pyq' ? 'year' : testType;
    const payload: MockTestGenerationPayload = {
      courseId: this.inventory()!.courseId, isPublic: false, mode,
      requestId: crypto.randomUUID?.() ?? this.newRequestId(),
    };
    if (this.testType() === 'full') {
      payload.pyqYears = [this.fullPaper()!.year];
      payload.benchmarkPaper = this.fullPaper()!.benchmarkPaper!;
    } else {
      payload.questionCount = this.totalQuestions();
      if (this.testType() === 'pyq') payload.pyqYears = this.selectedYears();
      else if (this.testType() === 'subject') payload.subject = this.selectedSubjects();
      else if (this.testType() === 'mistakes') payload.sourceAttemptId = this.inventory()!.mistakePractice!.sourceAttemptId;
    }
    this.isLaunching.set(true);
    this.launchProgress.set(0);
    void this.generateMockTest(payload);
  }

  private newRequestId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  }

  useRecommendation(subject: string): void {
    if (!availableSubject(this.inventory(), subject)) return;
    this.onTestTypeChange('subject');
    this.selectedSubjects.set([subject]);
    this.resetQuestionCount();
  }

  async recoverGeneration(): Promise<void> {
    if (this.isLaunching()) return;
    this.isLaunching.set(true);
    this.recoveryError.set('');
    const owner = this.store.appData()?.userDetails?.id;
    const currentOwner = () => !this.destroyRef.destroyed && this.store.appData()?.userDetails?.id === owner;
    try {
      await this.activeMockTest.refresh();
      if (!currentOwner()) return;
      if (this.activeMockTest.activeAttempt()) {
        this.mockTestGeneration.acknowledgePreparedAttempt();
        return;
      }
      const job = await this.mockTestGeneration.recover(job => {
        if (currentOwner()) this.launchProgress.set(job.progress);
      });
      if (job && currentOwner()) this.activeMockTest.resume(job.attemptId!);
    } catch {
      if (!this.destroyRef.destroyed) this.recoveryError.set('Could not check for a pending test. Retry preparation.');
    } finally {
      if (!this.destroyRef.destroyed) this.isLaunching.set(false);
    }
  }

  private async generateMockTest(payload: MockTestGenerationPayload): Promise<void> {
    const owner = this.store.appData()?.userDetails?.id;
    const currentOwner = () => !this.destroyRef.destroyed && this.store.appData()?.userDetails?.id === owner;
    try {
      const completedJob = await this.mockTestGeneration.generate(payload, (job: MockTestGenerationJob) => {
        if (currentOwner()) this.launchProgress.set(job.progress);
      });
      if (!currentOwner()) return;
      this.launchProgress.set(100);
      this.isLaunching.set(false);
      this.toastr.success(`${completedJob.questionIds?.length ?? 0} questions are ready.`, 'Test ready');
      await this.router.navigate(['/student/mock-test/attempt'], {
        queryParams: { attemptId: completedJob.attemptId },
      });
    } catch (error) {
      if (!currentOwner()) return;
      this.isLaunching.set(false);
      this.launchProgress.set(0);
      this.recoveryError.set('Check for your prepared test before starting another.');
      void this.activeMockTest.refresh();
      this.inventoryResource.reload();
      const message = error instanceof HttpErrorResponse && typeof error.error?.message === 'string'
        ? error.error.message
        : error instanceof Error ? error.message : 'Failed to generate mock test.';
      this.toastr.error(message, 'Generation Error');
    }
  }
}
