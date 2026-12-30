import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { authStore } from '../../auth/store/auth.store';
import { Dashboard } from './dashboard';
import { IUserProfile } from '../../../shared/models/global.interface';
import { ActiveMockTestService } from '../../../core/services/active-mock-test.service';

vi.mock('@ionic/angular/standalone', () => ({ AlertController: class {} }));

describe('Dashboard widgets', () => {
  let fixture: ComponentFixture<Dashboard>;
  let http: HttpTestingController;
  const user = signal<IUserProfile | null>(null);
  const activeAttempt = signal<{ attemptId: string; title: string; status: string } | null>(null);

  beforeEach(() => {
    user.set(null);
    activeAttempt.set(null);
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: authStore, useValue: { userData: user } },
        { provide: ActiveMockTestService, useValue: { activeAttempt } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  function load(response: object) {
    http.expectOne(req => req.url.endsWith('/api/dashboard')).flush(response);
    fixture.detectChanges();
  }

  it('keeps the full widget inventory visible on an empty dashboard', () => {
    load({ recentMockTests: [] });
    const root: HTMLElement = fixture.nativeElement;
    const labels = Array.from(root.querySelectorAll('.stat-card-label, h2'), el => el.textContent?.trim());
    expect(labels).toEqual(expect.arrayContaining([
      'Score', 'Percentile', 'All India rank', 'Time spent', 'Practice. Compete. Improve.',
      'Latest result', 'Recent mock tests', 'Subject mastery', 'Your strengths',
      'Topics to revisit', 'What to do next', 'AI study mentor',
    ]));
    expect(root.querySelectorAll('.quick-stats .stat-card-footer')).toHaveLength(3);
    expect(root.querySelectorAll('.metrics .stat-card-footer')).toHaveLength(4);
    expect(root.textContent).toContain('Complete a mock test to see your score.');
    expect(root.textContent).toContain('Finish two mock tests of the same type');
    expect(root.querySelector('.last-score > strong')?.textContent?.trim()).toBe('—');
  });

  it('reflects the shared prepared attempt and removes it once finalized', () => {
    load({ recentMockTests: [] });
    activeAttempt.set({ attemptId: 'prepared', title: 'Practice test', status: 'ready' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Your test is ready');
    activeAttempt.set(null);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Practice. Compete. Improve.');
  });

  it('fills only widgets with reported values and preserves a submitted zero score', () => {
    load({
      recentMockTests: [{ _id: 'attempt', date: '2026-01-15T12:00:00Z', score: 0, percentile: 0 }],
      airRank: 0,
      strengthAreas: [{ topic: 'Cell division', score: 80 }],
      recommendations: { nextSteps: ['Review mitosis'] },
    });
    const root: HTMLElement = fixture.nativeElement;
    expect(Array.from(root.querySelectorAll('.metrics .stat-value'), el => el.textContent?.trim()))
      .toEqual(['0%', '—', '—', '—']);
    expect(root.textContent).toContain('Cell division');
    expect(root.textContent).toContain('Review mitosis');
    expect(root.textContent).toContain('No topics flagged');
    expect(root.textContent).not.toContain('No personal recommendations');
    expect(root.querySelector('app-score-trend svg')).toBeNull();
  });

  it('plots only submitted scores, in submission order', () => {
    load({
      recentMockTests: [
        { _id: 'unfinished', score: 94 },
        { _id: 'newer', date: '2026-02-05T10:00:00Z', score: 70 },
        { _id: 'older', date: '2026-02-01T10:00:00Z', score: 0 },
      ],
    });
    const chart = fixture.nativeElement.querySelector('app-score-trend svg') as SVGElement;
    expect(chart.getAttribute('aria-label')).toBe('Scores from oldest to newest: 0%, 70%');
    expect(chart.querySelectorAll('circle')).toHaveLength(2);
  });

  it('only advertises confirmed full papers and eligible subject recommendations', async () => {
    load({ recentMockTests: [], whatToDoNext: [
      { action: 'Practise physics', details: 'Review mechanics.', tag: 'Physics practice', subject: 'physics' },
      { action: 'Practise mathematics', details: 'Review algebra.', tag: 'Mathematics practice', subject: 'Mathematics' },
    ] });
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).not.toContain('Practise NEET 2020 E1');
    expect(root.textContent).not.toContain('Physics practice');
    user.set({ id: 'u', email: 'student@example.com', userName: 'Student', role: 'student',
      course: [{ id: 'neet', name: 'NEET', isCurrentlyActive: true, subjects: [] }],
      streak: 0, isPremium: false, isUserVerified: true });
    fixture.detectChanges();
    TestBed.tick();
    const counts = { totalQuestions: 180, verifiedQuestions: 180, availableQuestions: 180 };
    http.expectOne(req => req.url.endsWith('/api/test/configuration') && req.params.get('courseId') === 'neet').flush({ success: true, data: {
      courseId: 'neet', ...counts,
      subjects: [{ name: 'Physics', ...counts }],
      papers: [{ label: 'NEET 2020 E1', benchmarkPaper: 'neet-2020-e1', complete: true, expectedQuestions: 180, availableQuestions: 180, durationSeconds: 10800 }],
    } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Practise NEET 2020 E1');
    expect(root.textContent).toContain('Physics practice');
    expect(root.textContent).not.toContain('Mathematics practice');
  });
});
