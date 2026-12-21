import { Component, DestroyRef, inject, OnInit, computed, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { appStore } from '../../core/store/app.store';
import { ActiveMockTestService } from '../../core/services/active-mock-test.service';
import {
  MockTestGenerationJob,
  MockTestGenerationPayload,
  MockTestGenerationService,
} from './services/mock-test-generation.service';
import {
  BadgeComponent,
  ChipSelectComponent,
  ChipOption,
  SegmentTabsComponent,
  SegmentTab,
  StatCardComponent,
  ProgressBarComponent,
} from '../../shared/components/ui';

export interface SubjectOption {
  id: string;
  name: string;
  icon: string;
  checked: boolean;
}

@Component({
  selector: 'app-generate-mocktest',
  standalone: true,
  imports: [
    CommonModule,
    BadgeComponent,
    ChipSelectComponent,
    SegmentTabsComponent,
    ProgressBarComponent,
  ],
  templateUrl: './generate-mocktest.html',
  styleUrl: './generate-mocktest.css',
})
export class GenerateMockTest implements OnInit {
  private toastr = inject(ToastrService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  readonly fullPaper = signal(false);
  private mockTestGeneration = inject(MockTestGenerationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly activeMockTest = inject(ActiveMockTestService);
  readonly store = inject(appStore);

  testType = signal<'pyq' | 'subject' | 'custom'>('pyq');
  difficulty = signal<'easy' | 'medium' | 'hard' | 'adaptive'>('easy');

  readonly testTypeTabs: SegmentTab[] = [
    { id: 'pyq', label: 'Past PYQ Paper', count: 8 },
    { id: 'subject', label: 'Subject Drill', count: 3 },
    { id: 'custom', label: 'AI Adaptive Drill' },
  ];

  subjects = signal<SubjectOption[]>([
    { id: 'physics', name: 'Physics', icon: '⚛️', checked: true },
    { id: 'chemistry', name: 'Chemistry', icon: '🧪', checked: true },
    { id: 'mathematics', name: 'Mathematics', icon: '📐', checked: true },
    { id: 'biology', name: 'Biology', icon: '🧬', checked: false },
  ]);

  readonly subjectChipOptions = computed<ChipOption[]>(() => {
    return this.subjects().map((s) => ({
      id: s.id,
      label: s.name,
      icon: s.icon,
      badge: '30 Qs',
    }));
  });

  readonly selectedSubjectIds = computed<(string | number)[]>(() => {
    return this.subjects()
      .filter((s) => s.checked)
      .map((s) => s.id);
  });

  availableYears: number[] = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];
  selectedYears = signal<number[]>([2024]);

  readonly yearChipOptions = computed<ChipOption[]>(() => {
    return this.availableYears.map((y) => ({
      id: y,
      label: `${y}`,
    }));
  });

  readonly difficultyChipOptions: ChipOption[] = [
    { id: 'easy', label: 'Easy (Confidence Sprint)' },
    { id: 'medium', label: 'Medium (NTA Benchmark)' },
    { id: 'hard', label: 'Hard (Top 1% Crucible)' },
    { id: 'adaptive', label: 'Adaptive (Dynamic AI)' },
  ];

  isLaunching = signal(false);
  launchProgress = signal(0);
  generatedQuestionIds: string[] = [];
  generationJobId: string | null = null;

  get activeCourseId(): string | null {
    const courses = this.store.appData()?.userDetails?.course;
    if (!courses || courses.length === 0) return null;
    const active = courses.find((c) => c.isCurrentlyActive);
    return active ? active.id : courses[0].id;
  }

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    if (params.get('paper') === 'neet-2020-e1') this.chooseFullPaper(true);
    const subject = params.get('subject')?.trim();
    if (subject && subject.length <= 80) {
      const id = subject.toLowerCase();
      this.onTestTypeChange('subject');
      if (!this.subjects().some(s => s.id === id)) {
        this.subjects.update(rows => [...rows, { id, name: subject, icon: '', checked: true }]);
      }
      this.onSubjectSelectionChange([id]);
    }
  }

  chooseFullPaper(checked: boolean) {
    this.fullPaper.set(checked);
    if (checked) this.selectedYears.set([2020]);
  }

  onTestTypeChange(type: string): void {
    const t = type as 'pyq' | 'subject' | 'custom';
    this.testType.set(t);
    this.fullPaper.set(false);

    if (t === 'pyq') {
      this.subjects.update((subs) =>
        subs.map((sub) => ({ ...sub, checked: sub.id !== 'biology' }))
      );
    }
  }

  onSubjectSelectionChange(selectedIds: (string | number)[]): void {
    if (this.testType() === 'pyq') return; // PYQ tests use standard syllabus
    this.subjects.update((subs) =>
      subs.map((sub) => ({
        ...sub,
        checked: selectedIds.includes(sub.id),
      }))
    );
  }

  onYearSelectionChange(years: (string | number)[]): void {
    this.fullPaper.set(false);
    this.selectedYears.set(years as number[]);
  }

  onDifficultySelectionChange(diffs: (string | number)[]): void {
    if (diffs.length > 0) {
      this.difficulty.set(diffs[0] as 'easy' | 'medium' | 'hard' | 'adaptive');
    }
  }

  get totalQuestions(): number {
    if (this.fullPaper()) return 180;
    if (this.testType() === 'pyq') return 90;
    return this.subjects().filter((s) => s.checked).length * 30;
  }

  get timeLimitMinutes(): number {
    if (this.fullPaper()) return 180;
    if (this.testType() === 'pyq') return 180;
    return this.subjects().filter((s) => s.checked).length * 60;
  }

  get attemptMode(): string {
    return this.testType() === 'custom' && this.difficulty() === 'adaptive'
      ? 'ADAPTIVE AI'
      : 'NTA SIMULATED';
  }

  get estimatedPercentileRange(): string {
    if (this.testType() !== 'custom') return '78 - 86%';
    switch (this.difficulty()) {
      case 'easy':
        return '85 - 92%';
      case 'medium':
        return '78 - 86%';
      case 'hard':
        return '70 - 80%';
      default:
        return '82 - 90%';
    }
  }

  getSelectedSubjectsSummary(): string {
    if (this.fullPaper()) return 'Physics, Chemistry, Biology';
    if (this.testType() === 'pyq') return 'Subjects in the selected papers';
    const checked = this.subjects()
      .filter((s) => s.checked)
      .map((s) => s.name);
    return checked.length > 0 ? checked.join(', ') : 'None';
  }

  startMockTest(): void {
    const ongoing = this.activeMockTest.activeAttempt();
    if (ongoing) {
      this.activeMockTest.resume(ongoing.attemptId);
      return;
    }
    if (this.isLaunching()) return;

    if (this.testType() === 'pyq' && this.selectedYears().length === 0) {
      this.toastr.error('Please select at least one PYQ year to generate the test.', 'Configuration Incomplete');
      return;
    }

    const checkedCount = this.subjects().filter((s) => s.checked).length;
    if (checkedCount === 0) {
      this.toastr.error('Please select at least one subject to generate the test.', 'Configuration Incomplete');
      return;
    }

    const courseId = this.activeCourseId;
    if (!courseId) {
      this.toastr.error('No active course found. Please complete your profile first.', 'Profile Required');
      return;
    }

    const selectedSubjects = this.subjects()
      .filter((s) => s.checked)
      .map((s) => s.name);

    const apiPayload: MockTestGenerationPayload = { courseId, isPublic: false };

    if (this.testType() === 'pyq') {
      apiPayload.pyqYears = this.selectedYears();
      if (this.fullPaper()) apiPayload.benchmarkPaper = 'neet-2020-e1';
    } else if (this.testType() === 'subject') {
      apiPayload.subject = selectedSubjects;
    } else if (this.testType() === 'custom') {
      apiPayload.subject = selectedSubjects;
      apiPayload.difficulty = this.difficulty();
    }

    this.isLaunching.set(true);
    this.launchProgress.set(0);

    void this.generateMockTest(apiPayload);
  }

  private async generateMockTest(payload: MockTestGenerationPayload): Promise<void> {
    try {
      const completedJob = await this.mockTestGeneration.generate(
        payload,
        (job: MockTestGenerationJob) => {
          if (this.destroyRef.destroyed) return;
          this.generationJobId = job.jobId;
          this.launchProgress.set(job.progress);
        },
      );
      if (this.destroyRef.destroyed) return;

      this.generatedQuestionIds = completedJob.questionIds || [];
      this.launchProgress.set(100);
      this.isLaunching.set(false);
      this.toastr.success(
        `${this.generatedQuestionIds.length} questions are ready.`,
        'Simulation Launched',
      );
      await this.router.navigate(['/student/mock-test/attempt'], {
        queryParams: { attemptId: completedJob.attemptId },
      });
      console.log('Mock test generation completed:', completedJob);
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.isLaunching.set(false);
      this.launchProgress.set(0);
      void this.activeMockTest.refresh();
      const message = error instanceof HttpErrorResponse && typeof error.error?.message === 'string'
        ? error.error.message
        : error instanceof Error ? error.message : 'Failed to generate mock test.';
      this.toastr.error(message, 'Generation Error');
      console.error('Mock test generation failed:', error);
    }
  }
}
