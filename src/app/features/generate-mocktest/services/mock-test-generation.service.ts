import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../../enviroment/enviroment';
import { authStore } from '../../../features/auth/store/auth.store';

export interface MockTestGenerationPayload {
  courseId: string;
  subject?: string[];
  pyqYears?: number[];
  benchmarkPaper?: string;
  mode?: 'quick' | 'year' | 'subject' | 'full' | 'mistakes';
  sourceAttemptId?: string;
  requestId?: string;
  questionCount?: number;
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
  private readonly limit = 120_000;
  private readonly memoryPending = new Map<string, MockTestGenerationPayload>();

  private pendingKey(): string | null {
    const user = this.auth.userData()?.id;
    return user ? 'pending-test:' + user : null;
  }

  private writePending(key: string, payload: MockTestGenerationPayload): void {
    this.memoryPending.set(key, payload);
    try { sessionStorage.setItem(key, JSON.stringify(payload)); } catch { /* Recovery can use the server job. */ }
  }

  private clearPending(key: string | null): void {
    if (!key) return;
    this.memoryPending.delete(key);
    try { sessionStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
  }

  private readPending(key: string | null): MockTestGenerationPayload | null {
    if (!key) return null;
    if (this.memoryPending.has(key)) return this.memoryPending.get(key)!;
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const payload = JSON.parse(raw) as MockTestGenerationPayload;
      if (!payload || typeof payload.courseId !== 'string' || typeof payload.requestId !== 'string' ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(payload.requestId) ||
        payload.isPublic !== false) throw new Error('Invalid saved request');
      return payload;
    } catch {
      this.clearPending(key);
      return null;
    }
  }

  acknowledgePreparedAttempt(): void {
    this.clearPending(this.pendingKey());
  }

  async recover(onProgress: (job: MockTestGenerationJob) => void): Promise<MockTestGenerationJob | null> {
    const key = this.pendingKey();
    const session = this.auth.sessionVersion();
    const { data } = await firstValueFrom(
      this.http.get<{ data: MockTestGenerationJob | null }>(this.jobsUrl + 'active').pipe(timeout(10000)),
    );
    if (session !== this.auth.sessionVersion()) throw new Error('Session changed');
    if (data) return this.follow(data, onProgress, key, session);
    const stored = this.readPending(key);
    if (!stored) return null;
    return this.generate(stored, onProgress);
  }

  async generate(
    payload: MockTestGenerationPayload,
    onProgress: (job: MockTestGenerationJob) => void,
  ): Promise<MockTestGenerationJob> {
    const session = this.auth.sessionVersion();
    const key = payload.requestId ? this.pendingKey() : null;
    if (key) this.writePending(key, payload);
    let response: StartMockTestResponse;
    try {
      response = await firstValueFrom(
      this.http.post<StartMockTestResponse>(
        `${BASE_BACKEND_URL}/api/test/generate-mock-test`,
        payload,
      ).pipe(timeout(10000)),
      );
    } catch (error) {
      if (key && error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500) {
        this.clearPending(key);
      }
      throw error;
    }
    if (session !== this.auth.sessionVersion()) throw new Error('Session changed');
    return this.follow(response.data, onProgress, key, session);
  }

  private async follow(initial: MockTestGenerationJob, onProgress: (job: MockTestGenerationJob) => void, key: string | null, session: number) {
    const jobUrl = this.jobsUrl + encodeURIComponent(initial.jobId);
    let job = initial;
    if (job.status !== 'completed' && job.status !== 'failed') {
      try {
        job = await this.streamJob(jobUrl, job => {
          if (session !== this.auth.sessionVersion()) throw new Error('Session changed');
          onProgress(job);
        });
      } catch {
        job = await this.pollJob(jobUrl, onProgress, session);
      }
    }
    if (session !== this.auth.sessionVersion()) throw new Error('Session changed');
    this.clearPending(key);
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
    const timer = setTimeout(() => controller.abort(), 15000);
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
      clearTimeout(timer);
      controller.abort();
      reader?.releaseLock();
    }
  }

  private async pollJob(
    jobUrl: string,
    onProgress: (job: MockTestGenerationJob) => void,
    session: number,
  ): Promise<MockTestGenerationJob> {
    const until = Date.now() + this.limit;
    while (Date.now() < until) {
      if (session !== this.auth.sessionVersion()) throw new Error('Session changed');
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
    throw new Error('Preparation is taking longer than expected. Resume preparation to check the same test.');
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
