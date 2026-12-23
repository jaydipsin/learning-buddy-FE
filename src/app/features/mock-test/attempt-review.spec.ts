import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AttemptReview } from './attempt-review';

describe('Attempt review', () => {
  it('shows the course result, filters mistakes, and links to another practice test', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: {
          snapshot: { queryParamMap: convertToParamMap({}) },
          paramMap: of(convertToParamMap({ attemptId: 'completed' })),
        } },
      ],
    });
    const fixture = TestBed.createComponent(AttemptReview);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const item = { prompt: 'Question', subject: 'Mathematics', options: [{ label: 'A', text: '4' }],
      selected: 'A', correctLabels: ['A'], diagrams: [], explanation: null, marks: 3 };
    http.expectOne(req => req.url.endsWith('/attempts/completed/result')).flush({ data: {
      title: 'Mathematics practice', courseId: 'math', format: 'Practice', submittedAt: '2026-01-01',
      marks: 2, maximum: 6, correct: 1, incorrect: 1, unanswered: 0, accuracy: 50, timeTaken: 60,
      benchmark: null, subjects: [{ subject: 'Mathematics', marks: 2, maximum: 6, correct: 1, incorrect: 1, unanswered: 0 }],
      review: [{ ...item, id: 'correct', outcome: 'correct' }, { ...item, id: 'missed', outcome: 'incorrect', marks: -1 }],
    } });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('50% accuracy');
    expect(root.textContent).toContain('Subject performance');
    fixture.componentInstance.setFilter(true);
    fixture.detectChanges();
    expect(fixture.componentInstance.items().map(q => q.id)).toEqual(['missed']);
    const link = Array.from(root.querySelectorAll('a')).find(a => a.textContent?.includes('Practise my mistakes'));
    expect(link?.getAttribute('href')).toContain('courseId=math');
    expect(link?.getAttribute('href')).toContain('sourceAttemptId=completed');
    expect(root.textContent).not.toContain('Explanation');
    http.verify();
  });
});
