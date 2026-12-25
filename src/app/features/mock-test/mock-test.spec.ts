import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ActiveMockTestService } from '../../core/services/active-mock-test.service';
import { MockTest } from './mock-test';
import { QuestionPrompt } from './question-prompt';
import { StudyText } from './study-text';

vi.mock('@ionic/angular/standalone', () => ({ AlertController: class {} }));

describe('Mock test reading view', () => {
  function attemptFixture(activeMockTest = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActiveMockTestService, useValue: activeMockTest },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({ attemptId: 'attempt' })) } },
      ],
    });
    const fixture = TestBed.createComponent(MockTest);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController), component: fixture.componentInstance };
  }
  const question = {
    id: 'q', subject: 'Mathematics', prompt: 'What is 2 + 2?',
    options: [{ label: 'A', text: '4' }, { label: 'B', text: '5' }],
  };
  const prepared = { attemptId: 'attempt', testId: 'test', title: 'Practice', courseId: 'course', questionCount: 1,
    durationSeconds: 300, maximumMarks: 3, correctMarks: 3, negativeMarks: 0, serverTime: 0, expiresAt: null,
    status: 'ready', remainingSeconds: 300, questions: [], answers: [] };
  const running = { ...prepared, status: 'in-progress', expiresAt: 300000, questions: [question] };

  it('shows instructions without questions or countdown until the explicit start', async () => {
    const { fixture, http, component } = attemptFixture({ refresh: vi.fn() });
    http.expectOne(req => req.url.endsWith('/questions')).flush({ data: prepared });
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Your test is ready');
    expect(fixture.nativeElement.querySelector('[role=timer]')).toBeNull();
    expect(component.loadedQuestions()).toEqual([]);
    const starting = component.startAttempt();
    http.expectOne(req => req.url.endsWith('/start')).flush({ data: running });
    await starting;
    fixture.detectChanges();
    expect(component.currentQuestion()?.id).toBe('q');
    expect(component.timerWarning()).toBe(false);
    expect(fixture.nativeElement.querySelector('[role=timer]')).not.toBeNull();
    http.verify();
  });

  it('reloads the attempt when a retried Start receives a conflict', async () => {
    const refresh = vi.fn();
    const { http, component } = attemptFixture({ refresh });
    http.expectOne(req => req.url.endsWith('/questions')).flush({ data: prepared });
    await Promise.resolve();
    const first = component.startAttempt();
    http.expectOne(req => req.url.endsWith('/start')).error(new ProgressEvent('error'));
    await first;
    const retry = component.startAttempt();
    http.expectOne(req => req.url.endsWith('/start')).flush({}, { status: 409, statusText: 'Conflict' });
    await Promise.resolve();
    http.expectOne(req => req.url.endsWith('/questions')).flush({ data: running });
    await retry;
    expect(component.status()).toBe('in-progress');
    expect(component.currentQuestion()?.id).toBe('q');
    expect(component.error()).toBe('');
    expect(refresh).toHaveBeenCalled();
    http.verify();
  });

  it('replays a lost answer response before saving the newer desired answer and mark', async () => {
    const { http, component } = attemptFixture();
    http.expectOne(req => req.url.endsWith('/questions')).flush({ data: running });
    await Promise.resolve();
    component.selectAnswer('A');
    const original = http.expectOne(req => req.url.endsWith('/submit-answer/attempt'));
    expect(original.request.body).toMatchObject({ answer: 'A', expectedRevision: 0, markedForReview: false });
    component.selectAnswer('B');
    component.toggleMark();
    // The server saved A at revision 1, but its response was lost.
    original.error(new ProgressEvent('error'));
    await vi.waitFor(() => expect(component.saving().size).toBe(0));
    expect(component.unsavedCount()).toBe(1);
    component.retryUnsaved();
    const replay = http.expectOne(req => req.url.endsWith('/submit-answer/attempt'));
    expect(replay.request.body).toEqual(original.request.body);
    replay.flush({ data: { questionId: 'q', selectedOptionIndex: 0, revision: 1 } });
    await Promise.resolve();
    const latest = http.expectOne(req => req.url.endsWith('/submit-answer/attempt'));
    expect(latest.request.body).toMatchObject({ answer: 'B', markedForReview: true, expectedRevision: 1 });
    latest.flush({ data: { questionId: 'q', selectedOptionIndex: 1, markedForReview: true, revision: 2 } });
    await vi.waitFor(() => expect(component.saving().size).toBe(0));
    expect(component.answers()['q']).toBe('B');
    expect(component.marked().has('q')).toBe(true);
    expect(component.unsavedCount()).toBe(0);
    http.verify();
  });

  it('restores saved answer and review mark, reconciles conflicting edits, and can clear', async () => {
    const { fixture, http, component } = attemptFixture();
    const previous = { questionId: 'q', selectedOptionIndex: 1, revision: 3, markedForReview: true };
    http.expectOne(req => req.url.endsWith('/questions')).flush({ data: { ...running, answers: [previous] } });
    await Promise.resolve();
    fixture.detectChanges();
    expect(component.answers()['q']).toBe('B');
    expect(component.marked().has('q')).toBe(true);
    component.selectAnswer('A');
    http.expectOne(req => req.url.endsWith('/submit-answer/attempt')).flush({}, { status: 409, statusText: 'Conflict' });
    await Promise.resolve();
    const latest = { ...previous, revision: 4, markedForReview: false };
    http.expectOne(req => req.url.endsWith('/questions')).flush({ data: { ...running, answers: [latest] } });
    await vi.waitFor(() => expect(component.saving().size).toBe(0));
    expect(component.answers()['q']).toBe('B');
    expect(component.marked().has('q')).toBe(false);
    expect(component.error()).toContain('another session');
    component.clearAnswer();
    const clear = http.expectOne(req => req.url.endsWith('/submit-answer/attempt'));
    expect(clear.request.body).toMatchObject({ answer: null, expectedRevision: 4, markedForReview: false });
    clear.flush({ data: { questionId: 'q', selectedOptionIndex: null, isSkipped: true, revision: 5 } });
    await vi.waitFor(() => expect(component.saving().size).toBe(0));
    expect(component.answeredCount()).toBe(0);
    http.verify();
  });

  it('uses the server terminal status when the deadline passes during completion', async () => {
    const complete = vi.fn(async () => 'expired');
    const { http, component } = attemptFixture({ complete });
    http.expectOne(req => req.url.endsWith('/questions')).flush({ data: running });
    await Promise.resolve();
    await component.finishAttempt();
    expect(complete).toHaveBeenCalledWith('attempt');
    expect(component.status()).toBe('expired');
    http.verify();
  });

  it('ignores a delayed questions response after completion and keeps the timer stopped', async () => {
    const { http, component, fixture } = attemptFixture({ complete: vi.fn(async () => 'completed') });
    http.expectOne(req => req.url.endsWith('/questions')).flush({ data: running });
    await Promise.resolve();
    const loading = component.loadAttempt();
    const delayed = http.expectOne(req => req.url.endsWith('/questions'));
    await component.finishAttempt();
    delayed.flush({ data: { ...running, remainingSeconds: 299 } });
    await loading;
    fixture.detectChanges();
    expect(component.status()).toBe('completed');
    expect(component.isComplete()).toBe(true);
    expect(component.isLoadingQuestion()).toBe(false);
    expect(component.remainingSeconds()).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Test complete');
    expect(fixture.nativeElement.querySelector('[role=timer]')).toBeNull();
    http.verify();
  });
  it('keeps subscripts and powers attached, including signs and isotope labels', () => {
    const fixture = TestBed.createComponent(StudyText);
    fixture.componentRef.setInput('text', '[Co(NH₃)₆]³⁺ ⇌ 10⁻¹² × εᵣ + ²³⁵₉₂U');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toBe('[Co(NH3)6]3+ ⇌ 10−12 × εr + 23592U');
    expect([...el.querySelectorAll('sup')].map(s => s.textContent)).toEqual(['3+', '−12', '235']);
    expect([...el.querySelectorAll('sub')].map(s => s.textContent)).toEqual(['3', '6', 'r', '92']);
    expect(el.querySelector('.nuclide')?.textContent).toBe('23592U');
  });

  it('keeps bar and hat notation distinct and treats unknown notation as plain text', () => {
    const fixture = TestBed.createComponent(StudyText);
    fixture.componentRef.setInput('text', 'A̅ + k̂ < 2 <img src=x> CO2 / 1.5 × 10^3');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.bar')?.textContent).toBe('A');
    expect(el.querySelector('.hat')?.textContent).toBe('k');
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<img src=x> CO2 / 1.5 × 10^3');
  });

  it('handles both matching formats, including commas within an entry', () => {
    const fixture = TestBed.createComponent(QuestionPrompt);
    const el: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('prompt',
      'Match.\nList I: (a) First, with detail, (b) Second\nList II: (i) H₂O, (ii) NO\nChoose one.');
    fixture.detectChanges();
    expect(el.querySelectorAll('li')).toHaveLength(4);
    expect(el.querySelector('li')?.textContent).toBe('(a) First, with detail');
    expect(el.querySelector('sub')?.textContent).toBe('2');
    expect(el.textContent).toContain('Choose one.');
    fixture.componentRef.setInput('prompt',
      'Match.\nName\n(a) A\n(b) B\n(c) C\n(d) D\nUse\n(i) I\n(ii) II\n(iii) III\n(iv) IV');
    fixture.detectChanges();
    expect(el.querySelectorAll('li')).toHaveLength(8);
    expect(el.querySelectorAll('h3')[1].textContent).toBe('Use');
  });

  it('aligns complete truth tables and preserves incomplete rows as text', () => {
    const fixture = TestBed.createComponent(QuestionPrompt);
    const el: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('prompt', 'A   B   Y\n0   0   1\n0   1   0\nWhat is Y?');
    fixture.detectChanges();
    expect(el.querySelectorAll('th')).toHaveLength(3);
    expect(el.querySelectorAll('td')).toHaveLength(6);
    fixture.componentRef.setInput('prompt', 'A   B   Y\n0   1\nStatement II: x < y');
    fixture.detectChanges();
    expect(el.querySelector('table')).toBeNull();
    expect(el.textContent).toContain('0   1');
    expect(el.querySelector('strong')?.textContent?.trim()).toBe('Statement II:');
  });

  it('autosaves the original label and serializes a changed answer and review mark', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActiveMockTestService, useValue: {} },
        { provide: ActivatedRoute, useValue: {
          queryParamMap: of(convertToParamMap({ attemptId: 'attempt' })),
        } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(MockTest);
    const el: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const questions = ['one', 'two'].map(id => ({
      id, subject: 'Physics', prompt: 'Find ε₀', passageText: 'Take π = 3.14',
      options: [{ label: 'A', text: '10⁻⁶' }, { label: 'B', text: '10⁶' }],
    }));
    http.expectOne(req => req.url.endsWith('/attempts/attempt/questions')).flush({
      data: {
        questions, testId: 'test', remainingSeconds: 600, serverTime: 0, expiresAt: 600000,
        status: 'in-progress', answers: [],
      },
    });
    // The HTTP response resolves firstValueFrom before Angular renders the attempt.
    await Promise.resolve();
    fixture.detectChanges();
    expect(el.querySelector('.question-passage')?.textContent).toBe('Take π = 3.14');
    el.querySelectorAll('input')[1].click();
    el.querySelector<HTMLButtonElement>('[aria-label="Larger text"]')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.large-text .selected sup')?.textContent).toBe('6');
    const request = http.expectOne(req => req.url.endsWith('/submit-answer/attempt'));
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ testId: 'test', questionId: 'one', answer: 'B', markedForReview: false, expectedRevision: 0 });
    el.querySelectorAll('input')[0].click();
    fixture.componentInstance.toggleMark();
    request.flush({ success: true, data: { questionId: 'one', selectedOptionIndex: 1, revision: 1 } });
    await Promise.resolve();
    const next = http.expectOne(req => req.url.endsWith('/submit-answer/attempt'));
    expect(next.request.body).toEqual({ testId: 'test', questionId: 'one', answer: 'A', markedForReview: true, expectedRevision: 1 });
    next.flush({ success: true, data: { questionId: 'one', selectedOptionIndex: 0, markedForReview: true, revision: 2 } });
    await Promise.resolve();
    fixture.componentInstance.goToQuestion(1);
    fixture.detectChanges();
    expect(el.querySelector('input:checked')).toBeNull();
    fixture.componentInstance.previousQuestion();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('input:checked')?.value).toBe('A');
    expect(el.querySelector('fieldset')?.disabled).toBe(false);
    http.verify();
  });
});
