import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { authStore } from '../../auth/store/auth.store';
import { MockTestGenerationJob, MockTestGenerationService } from './mock-test-generation.service';

describe('MockTestGenerationService', () => {
  let service: MockTestGenerationService;
  let http: HttpTestingController;
  const payload = { courseId: 'course-id', isPublic: false };
  const jobId = 'job-id';
  const queued = { jobId, status: 'queued', progress: 0 };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: authStore, useValue: { accessToken: () => 'test-token', userData: () => ({ id: 'test-user' }), sessionVersion: () => 1 } },
      ],
    });
    service = TestBed.inject(MockTestGenerationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('checks the original job when the progress stream closes early', async () => {
    const progress = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('event: running\ndata: {"status":"running"}\n\n')));
    const generation = service.generate(payload, progress);
    const create = http.expectOne((req) => req.method === 'POST' && req.url.endsWith('/generate-mock-test'));
    create.flush({ success: true, data: queued });

    const completed: MockTestGenerationJob = {
      jobId, status: 'completed', progress: 100, attemptId: 'attempt-id', questionIds: ['question-id'],
    };
    await vi.waitFor(() => {
      const status = http.expectOne((req) => req.method === 'GET' && req.url.endsWith('/mock-test-jobs/' + jobId));
      status.flush({ success: true, data: completed });
    });
    await expect(generation).resolves.toEqual(completed);
    expect(progress).toHaveBeenLastCalledWith(completed);
  });

  it('keeps polling the same job until a long-running generation completes', async () => {
    vi.useFakeTimers();
    const progress = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('Progress stream unavailable');
    }));

    const generation = service.generate(payload, progress);
    http.expectOne((req) => req.method === 'POST' && req.url.endsWith('/generate-mock-test'))
      .flush({ success: true, data: queued });
    await vi.advanceTimersByTimeAsync(0);

    for (let check = 0; check < 13; check++) {
      const request = http.expectOne((req) =>
        req.method === 'GET' && req.url.endsWith('/mock-test-jobs/' + jobId),
      );
      request.flush({
        success: true,
        data: { jobId, status: 'running', progress: check },
      });
      await vi.advanceTimersByTimeAsync(1500);
    }

    const completed: MockTestGenerationJob = {
      jobId, status: 'completed', progress: 100, attemptId: 'attempt-id', questionIds: ['question-id'],
    };
    http.expectOne((req) =>
      req.method === 'GET' && req.url.endsWith('/mock-test-jobs/' + jobId),
    ).flush({ success: true, data: completed });

    await expect(generation).resolves.toEqual(completed);
    expect(progress).toHaveBeenLastCalledWith(completed);
  });

  it('surfaces a failed job without trying to generate a second paper', async () => {
    const failed = { jobId, status: 'failed', progress: 25, error: 'No matching questions' };
    vi.stubGlobal('fetch', vi.fn(async () => new Response('event: failed\ndata: ' + JSON.stringify(failed) + '\n\n')));
    const generation = service.generate(payload, vi.fn());
    http.expectOne((req) => req.method === 'POST' && req.url.endsWith('/generate-mock-test'))
      .flush({ success: true, data: queued });
    await expect(generation).rejects.toThrow('No matching questions');
  });

  it('recovers an active job without posting a second generation', async () => {
    const completed = { jobId, status: 'completed', progress: 100, attemptId: 'attempt', questionIds: ['q'] };
    vi.stubGlobal('fetch', vi.fn(async () => new Response('data: ' + JSON.stringify(completed) + '\n\n')));
    const work = service.recover(vi.fn());
    http.expectOne(req => req.url.endsWith('/mock-test-jobs/active')).flush({ data: queued });
    await expect(work).resolves.toEqual(completed);
  });
});
