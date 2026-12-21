import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../../enviroment/enviroment';
import { authStore } from '../../../features/auth/store/auth.store';

export interface MockTestGenerationPayload {
  courseId: string;
  subject?: string[];
  pyqYears?: number[];
  benchmarkPaper?: 'neet-2020-e1';
  difficulty?: 'easy' | 'medium' | 'hard' | 'adaptive';
  isPublic: boolean;
}

export interface MockTestGenerationJob {
  jobId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  progress: number;
  stage?: string;
  questionIds?: string[];
  mockTestId?: string;
  attemptId?: string;
  error?: string;
}

interface StartMockTestResponse {
  success: boolean;
  data: MockTestGenerationJob;
}

@Injectable({ providedIn: 'root' })
export class MockTestGenerationService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(authStore);
  private readonly jobsUrl = BASE_BACKEND_URL + '/api/test/mock-test-jobs/';

  async generate(
    payload: MockTestGenerationPayload,
    onProgress: (job: MockTestGenerationJob) => void,
  ): Promise<MockTestGenerationJob> {
    const response = await firstValueFrom(
      this.http.post<StartMockTestResponse>(
        `${BASE_BACKEND_URL}/api/test/generate-mock-test`,
        payload,
      ),
    );

    const jobUrl = this.jobsUrl + encodeURIComponent(response.data.jobId);
    let job: MockTestGenerationJob;
    try {
      job = await this.streamJob(jobUrl, onProgress);
    } catch {
      // A lost progress stream doesn't cancel the server job. Read that same job before offering a retry.
      job = await this.pollJob(jobUrl, onProgress);
    }
    if (job.status === 'failed') throw new Error(job.error || 'Mock-test generation failed.');
    if (!job.attemptId || !job.questionIds?.length) {
      throw new Error('Mock-test generation ended without a usable attempt.');
    }
    return job;
  }

  private async streamJob(
    jobUrl: string,
    onProgress: (job: MockTestGenerationJob) => void,
  ): Promise<MockTestGenerationJob> {
    const token = this.auth.accessToken();
    if (!token) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const controller = new AbortController();
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      const response = await fetch(jobUrl + '/events', {
        signal: controller.signal,
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!response.ok || !response.body) throw new Error('Unable to open the progress stream.');
      reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || '';
        for (const rawEvent of events) {
          const job = this.parseEvent(rawEvent);
          if (!job) continue;
          onProgress(job);
          if (job.status === 'failed' || job.status === 'completed') return job;
        }
        if (done) throw new Error('Progress stream closed before generation finished.');
      }
    } finally {
      controller.abort();
      reader?.releaseLock();
    }
  }

  private async pollJob(
    jobUrl: string,
    onProgress: (job: MockTestGenerationJob) => void,
  ): Promise<MockTestGenerationJob> {
    while (true) {
      try {
        const { data: job } = await firstValueFrom(
          this.http.get<StartMockTestResponse>(jobUrl).pipe(timeout({ first: 2500 })),
        );
        onProgress(job);
        if (job.status === 'completed' || job.status === 'failed') return job;
      } catch (error) {
        if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500) {
          throw error;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  private parseEvent(rawEvent: string): MockTestGenerationJob | null {
    const data = rawEvent
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .join('\n');

    if (!data) {
      return null;
    }

    try {
      return JSON.parse(data) as MockTestGenerationJob;
    } catch {
      throw new Error('Received invalid mock-test progress data.');
    }
  }
}
