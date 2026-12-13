import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { authStore } from '../../auth/store/auth.store';
import { Dashboard } from './dashboard';

describe('Dashboard widgets', () => {
  let fixture: ComponentFixture<Dashboard>;
  let http: HttpTestingController;

  beforeEach(() => {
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
        { provide: authStore, useValue: { userData: () => null } },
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
      'Score', 'Percentile', 'All India rank', 'Time spent', 'Your next mock test',
      'Latest result', 'Recent mock tests', 'Subject mastery', 'Your strengths',
      'Topics to revisit', 'What to do next', 'AI study mentor',
    ]));
    expect(root.querySelectorAll('.stat-card-footer')).toHaveLength(4);
    for (const panel of root.querySelectorAll('.panel')) {
      expect(panel.querySelector('p')?.textContent?.trim()).toBeTruthy();
    }
  });

  it('fills only widgets with reported values and preserves a submitted zero score', () => {
    load({
      recentMockTests: [{ _id: 'attempt', date: '2026-01-15T12:00:00Z', score: 0, percentile: 0 }],
      airRank: 0,
      strengthAreas: [{ topic: 'Cell division', score: 80 }],
      recommendations: { nextSteps: ['Review mitosis'] },
    });
    const root: HTMLElement = fixture.nativeElement;
    expect(Array.from(root.querySelectorAll('.stat-value'), el => el.textContent?.trim()))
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
});
