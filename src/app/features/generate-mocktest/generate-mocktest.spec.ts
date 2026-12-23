import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { ActiveMockTestService } from '../../core/services/active-mock-test.service';
import { QuestionInventory } from '../../core/services/question-inventory.service';
import { appStore } from '../../core/store/app.store';
import { GenerateMockTest } from './generate-mocktest';
import { MockTestGenerationService } from './services/mock-test-generation.service';

function counts(total: number, available = total) {
  return { totalQuestions: total, verifiedQuestions: total, availableQuestions: available };
}

function inventory(courseId = 'neet'): QuestionInventory {
  return {
    courseId, courseName: 'NEET', updatedAt: '2026-12-21T00:00:00Z', ...counts(224, 210),
    defaultQuestionCount: 90, defaultDurationSeconds: 5400, correctMarks: 4, negativeMarks: 1,
    years: [{ year: 2020, ...counts(180) }, { year: 2024, ...counts(44, 30) }, { year: 2025, ...counts(0) }],
    subjects: [
      { name: 'Physics', ...counts(64, 50), topics: [] },
      { name: 'Biology', ...counts(160), topics: [] },
      { name: 'Mathematics', ...counts(0), topics: [] },
    ],
    difficulties: [],
    papers: [
      { id: 'e1', year: 2020, bookletCode: 'E1', label: 'NEET 2020 E1', ...counts(180),
        expectedQuestions: 180, complete: true, benchmarkPaper: 'neet-2020-e1', durationSeconds: 10800,
        subjects: ['Physics', 'Biology'] },
      { id: 'q4', year: 2024, bookletCode: 'Q4', label: 'NEET 2024 Q4', ...counts(44, 30),
        expectedQuestions: 180, complete: false, benchmarkPaper: null, durationSeconds: null, subjects: ['Physics'] },
    ],
  };
}

describe('Inventory-driven mock test configuration', () => {
  let fixture: ComponentFixture<GenerateMockTest>;
  let component: GenerateMockTest;
  let http: HttpTestingController;
  const course = signal('neet');
  const params = new BehaviorSubject(convertToParamMap({}));
  const generate = vi.fn();
  const navigate = vi.fn();
  const active = signal<{ attemptId: string; title: string } | null>(null);
  const resume = vi.fn();

  beforeEach(() => {
    course.set('neet');
    params.next(convertToParamMap({}));
    active.set(null);
    generate.mockReset().mockResolvedValue({ attemptId: 'attempt', questionIds: ['q1'] });
    navigate.mockReset().mockResolvedValue(true);
    resume.mockReset();
    TestBed.configureTestingModule({
      imports: [GenerateMockTest],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: params.value }, queryParamMap: params } },
        { provide: Router, useValue: { navigate } },
        { provide: appStore, useValue: { appData: () => ({ userDetails: { course: [{ id: course(), isCurrentlyActive: true }] } }), isLoading: () => false } },
        { provide: MockTestGenerationService, useValue: { generate } },
        { provide: ActiveMockTestService, useValue: { activeAttempt: active, resume, refresh: vi.fn() } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GenerateMockTest);
    component = fixture.componentInstance;
  });

  afterEach(() => http.verify());

  function request(courseId = 'neet') {
    fixture.detectChanges();
    TestBed.tick();
    return http.expectOne(req => req.method === 'GET' && req.url.endsWith('/api/test/configuration') && req.params.get('courseId') === courseId);
  }

  async function load(data = inventory()) {
    request(data.courseId).flush({ success: true, data });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('shows only real available options and computes the selected practice size, time and marks', async () => {
    await load();
    expect(component.modeOptions().map(option => option.id)).toEqual(['quick', 'subject', 'pyq', 'full']);
    expect(component.yearChipOptions().map(option => option.id)).toEqual([2024, 2020]);
    expect(component.subjectChipOptions().map(option => option.id)).toEqual(['Physics', 'Biology']);
    expect(component.totalQuestions()).toBe(10);
    expect(component.durationSeconds()).toBe(600);
    expect(component.maxMarks()).toBe(40);
    expect(fixture.nativeElement.textContent).not.toContain('question bank');
    expect(fixture.nativeElement.textContent).not.toContain('Percentile');
    component.onTestTypeChange('pyq');
    component.onYearSelectionChange([2024, 2020, 2025]);
    expect(component.maxQuestionCount()).toBe(90);
    component.requestedCount.set(17);
    component.startMockTest();
    expect(generate).toHaveBeenCalledWith({ courseId: 'neet', mode: 'year', requestId: expect.any(String), pyqYears: [2024, 2020], questionCount: 17, isPublic: false }, expect.any(Function));
  });

  it('validates full paper and uses its fixed count and duration independently of the practice maximum', async () => {
    params.next(convertToParamMap({ paper: 'neet-2020-e1' }));
    await load();
    expect(component.testType()).toBe('full');
    expect(component.totalQuestions()).toBe(180);
    expect(component.durationSeconds()).toBe(10800);
    component.startMockTest();
    expect(generate).toHaveBeenCalledWith({ courseId: 'neet', mode: 'full', requestId: expect.any(String), pyqYears: [2020], benchmarkPaper: 'neet-2020-e1', isPublic: false }, expect.any(Function));
  });

  it('rejects unavailable full paper and unknown subject deep links', async () => {
    params.next(convertToParamMap({ paper: 'neet-2020-e1' }));
    const data = inventory();
    data.papers[0].availableQuestions = 179;
    data.papers[1].expectedQuestions = null;
    await load(data);
    expect(component.modeOptions().map(option => option.id)).not.toContain('full');
    expect(component.selectionNotice()).toContain('unavailable');
    expect(fixture.nativeElement.textContent).not.toContain('Coverage unknown');
    params.next(convertToParamMap({ subject: 'Unknown' }));
    fixture.detectChanges();
    expect(component.selectionNotice()).toContain('no available');
    expect(component.subjectChipOptions().map(option => option.id)).not.toContain('Unknown');
  });

  it('selects a valid subject link and never submits counts outside the current limit', async () => {
    params.next(convertToParamMap({ subject: 'physics' }));
    await load();
    expect(component.selectedSubjects()).toEqual(['Physics']);
    expect(component.maxQuestionCount()).toBe(50);
    for (const invalid of [0, 51, 1.5, null]) {
      component.requestedCount.set(invalid);
      component.startMockTest();
    }
    expect(generate).not.toHaveBeenCalled();
    component.requestedCount.set(25);
    component.startMockTest();
    expect(generate).toHaveBeenCalledWith({ courseId: 'neet', mode: 'subject', requestId: expect.any(String), subject: ['Physics'], questionCount: 25, isPublic: false }, expect.any(Function));
  });

  it('blocks stale inventory after a course switch and handles an empty course', async () => {
    await load();
    course.set('jee');
    expect(component.canLaunch()).toBe(false);
    const empty: QuestionInventory = { ...inventory('jee'), courseName: 'JEE', ...counts(0), years: [], subjects: [], papers: [] };
    await load(empty);
    expect(component.modeOptions()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('No tests available yet');
    component.startMockTest();
    expect(generate).not.toHaveBeenCalled();
  });

  it('cancels a pending request when the course changes and rejects mismatched responses', async () => {
    const old = request();
    course.set('jee');
    const current = request('jee');
    expect(old.cancelled).toBe(true);
    current.flush({ success: true, data: inventory() });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.canLaunch()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Tests unavailable');
  });

  it('allows retry after a load error and keeps resume available', async () => {
    request().flush({}, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Try again');
    expect(component.canLaunch()).toBe(false);
    active.set({ attemptId: 'existing', title: 'Active test' });
    component.startMockTest();
    expect(resume).toHaveBeenCalledWith('existing');
    expect(generate).not.toHaveBeenCalled();
    active.set(null);
    component.inventoryResource.reload();
    await load();
    expect(component.canLaunch()).toBe(true);
  });

  it('uses mistake availability and source attempt for a practice session', async () => {
    params.next(convertToParamMap({ courseId: 'neet', sourceAttemptId: 'old-test' }));
    const data = { ...inventory(), mistakePractice: { sourceAttemptId: 'old-test', availableQuestions: 3 } };
    const configuration = request();
    expect(configuration.request.params.get('sourceAttemptId')).toBe('old-test');
    configuration.flush({ success: true, data });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.testType()).toBe('mistakes');
    expect(component.totalQuestions()).toBe(3);
    component.startMockTest();
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ mode: 'mistakes', sourceAttemptId: 'old-test', questionCount: 3 }), expect.any(Function));
  });

  it('chooses any supported complete paper and uses its own scoring policy', async () => {
    const data = inventory();
    data.papers.push({ ...data.papers[0], id: 'second', benchmarkPaper: 'other-2025-f1', label: 'Other paper',
      expectedQuestions: 20, availableQuestions: 20, durationSeconds: 1200, correctMarks: 3, negativeMarks: 0, maximumMarks: 60 });
    params.next(convertToParamMap({ paper: 'other-2025-f1' }));
    await load(data);
    expect(component.fullPapers()).toHaveLength(2);
    expect(component.fullPaper()?.benchmarkPaper).toBe('other-2025-f1');
    expect(component.maxMarks()).toBe(60);
    expect(component.negativeMarks()).toBe(0);
    component.selectedPaper.set('neet-2020-e1');
    expect(component.maxMarks()).toBe(720);
  });
});
