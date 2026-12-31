import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { timeout } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../../enviroment/enviroment';
import { authStore } from '../../auth/store/auth.store';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatMemory {
  revision: number;
  language: 'auto' | 'English' | 'Hindi' | 'Hinglish';
  style: 'auto' | 'hint' | 'steps' | 'quick';
  goal: string;
  minutes: number | null;
  topic: string;
  stickingPoint: string;
  nextStep: string;
}

export interface ReviewReference {
  attemptId: string;
  number: number;
}

export interface ChatRequest {
  message: string;
  courseId: string;
  review?: ReviewReference;
}

const endpoint = BASE_BACKEND_URL + '/api/dashboard/chat-with-ai-mentor';
const interrupted = 'The reply was interrupted. Please try again.';

export async function readReply(body: ReadableStream<Uint8Array>, onText: (text: string) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  let answer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error(interrupted);
      pending += decoder.decode(value, { stream: true });
      const frames = pending.split('\n');
      pending = frames.pop() ?? '';
      for (const line of frames) {
        if (!line) continue;
        const frame = JSON.parse(line);
        if (typeof frame.error === 'string') throw new Error(frame.error);
        if (frame.done === true && answer.trim()) {
          return { answer, limited: frame.limited === true, memory: frame.memory as ChatMemory | undefined };
        }
        if (typeof frame.delta !== 'string') throw new Error(interrupted);
        answer += frame.delta;
        onText(answer);
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly auth = inject(authStore);
  private readonly http = inject(HttpClient);

  history() {
    return this.http.get<{ data: { courseId: string; messages: ChatTurn[]; memory: ChatMemory } }>(endpoint)
      .pipe(timeout(10_000));
  }

  updateMemory(courseId: string, draft: ChatMemory, clear: boolean) {
    const { revision, ...memory } = draft;
    const url = endpoint + '/memory';
    const request = clear
      ? this.http.delete<{ data: ChatMemory }>(url, { body: { courseId, revision } })
      : this.http.put<{ data: ChatMemory }>(url, { courseId, revision, memory });
    return request.pipe(timeout(10_000));
  }

  async reply(request: ChatRequest, signal: AbortSignal, onText: (text: string) => void) {
    const version = this.auth.sessionVersion();
    const token = this.auth.accessToken();
    if (!token) throw new Error('Sign in again to chat.');
    const send = (accessToken: string) => fetch(endpoint, {
      method: 'POST', signal, credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson', Authorization: 'Bearer ' + accessToken },
      body: JSON.stringify(request),
    });
    let response = await send(token);
    if (response.status === 401 && version === this.auth.sessionVersion() && !signal.aborted) {
      const current = this.auth.accessToken();
      const refreshed = current && current !== token ? current : await this.auth.refreshAccessToken().catch(() => {
        if (this.auth.sessionVersion() === version) this.auth.expireSession();
        throw new Error('Sign in again to chat.');
      });
      if (version !== this.auth.sessionVersion() || signal.aborted) throw new Error(interrupted);
      response = await send(refreshed);
    }
    if (response.status === 401 && version === this.auth.sessionVersion()) this.auth.expireSession();
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.message || 'AI Buddy is unavailable. Please try again.');
    }
    if (!response.body || !response.headers.get('Content-Type')?.includes('application/x-ndjson')) {
      throw new Error('AI Buddy is unavailable. Please try again.');
    }
    return readReply(response.body, onText);
  }
}
