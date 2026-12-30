import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { ActiveMockTestService } from '../../core/services/active-mock-test.service';
import { StudyStreakService } from '../../core/services/study-streak.service';
import { HeaderComponent } from '../../shared/components/header/header';
import { Layout } from './layout';

// The layout tests stub the service, so Ionic's alert overlay can stay out of the test runtime.
vi.mock('@ionic/angular/standalone', () => ({ AlertController: class {} }));

@Component({ template: '' })
class TestPage {}

describe('Layout', () => {
  let fixture: ComponentFixture<Layout>;
  const attempt = {
    attemptId: 'active-attempt',
    title: 'NEET practice',
    questionCount: 20,
    answeredCount: 3,
  };
  const activeAttempt = signal<typeof attempt | null>(null);
  const mockTest = {
    completedAttempt: signal<string | null>(null),
    activeAttempt,
    remainingSeconds: signal(3661),
    refresh: vi.fn(async () => {}),
    clear: vi.fn(),
    resume: vi.fn(),
    confirmEnd: vi.fn(async (_answeredCount: number, _questionCount: number) => false),
    complete: vi.fn(async (_attemptId: string) => activeAttempt.set(null)),
  };

  beforeEach(async () => {
    activeAttempt.set(null);
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [Layout],
      providers: [
        provideRouter([
          { path: 'student/dashboard', component: TestPage },
          { path: 'student/chat', component: TestPage },
          { path: 'student/mock-test/attempt', component: TestPage },
        ]),
        { provide: ActiveMockTestService, useValue: mockTest },
        { provide: StudyStreakService, useValue: { refresh: vi.fn(), mobile: signal(false), event: signal(null) } },
      ],
    }).overrideComponent(Layout, {
      remove: { imports: [HeaderComponent] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    }).compileComponents();
    fixture = TestBed.createComponent(Layout);
    fixture.detectChanges();
  });

  it('shows the same attempt across student pages and hides it inside the test', async () => {
    const router = TestBed.inject(Router);
    expect(fixture.nativeElement.querySelector('.attempt-banner')).toBeNull();
    activeAttempt.set(attempt);
    for (const page of ['dashboard', 'chat']) {
      await router.navigateByUrl('/student/' + page);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.attempt-banner').textContent)
        .toContain('01:01:01');
    }
    fixture.nativeElement.querySelector('.attempt-banner .btn-primary').click();
    expect(mockTest.resume).toHaveBeenCalledWith(attempt.attemptId);
    await router.navigateByUrl('/student/mock-test/attempt?attemptId=' + attempt.attemptId);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.attempt-banner')).toBeNull();
  });

  it('keeps the attempt on cancel and ends only the confirmed attempt', async () => {
    activeAttempt.set(attempt);
    mockTest.confirmEnd.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await fixture.componentInstance.endActiveAttempt();
    expect(mockTest.complete).not.toHaveBeenCalled();
    expect(activeAttempt()).toEqual(attempt);
    await fixture.componentInstance.endActiveAttempt();
    expect(mockTest.confirmEnd).toHaveBeenCalledWith(3, 20);
    expect(mockTest.complete).toHaveBeenCalledExactlyOnceWith(attempt.attemptId);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.attempt-banner')).toBeNull();
  });
});
