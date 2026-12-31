import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { authStore } from '../../auth/store/auth.store';
import { ChatStore } from './chat.store';

describe('AI Buddy memory', () => {
  const note = {
    revision: 1, language: 'Hindi' as const, style: 'hint' as const, goal: '', minutes: 15,
    topic: 'Acceleration', stickingPoint: 'Direction', nextStep: 'Try a graph.',
  };
  const profile = (id: string, course: string) => ({ id, course: [{ id: course, name: course, isCurrentlyActive: true }] });

  it('isolates courses and sessions, and clears recent messages only after confirmation from the server', () => {
    const userData = signal(profile('first', 'neet'));
    const sessionVersion = signal(1);
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: authStore, useValue: { userData, sessionVersion } },
    ] });
    const store = TestBed.inject(ChatStore);
    const http = TestBed.inject(HttpTestingController);
    const history = () => http.expectOne(req => req.method === 'GET' && req.url.endsWith('/chat-with-ai-mentor'));
    TestBed.tick();
    history().flush({ data: { courseId: 'neet', messages: [{ role: 'user', content: 'Hello' }], memory: note } });
    expect(store.memory()?.topic).toBe('Acceleration');
    userData.set(profile('first', 'jee'));
    TestBed.tick();
    expect(store.memory()).toBeNull();
    expect(store.history()).toEqual([]);
    history().flush({ data: { courseId: 'jee', messages: [], memory: { ...note, topic: 'Calculus' } } });
    userData.set(profile('second', 'jee'));
    sessionVersion.set(2);
    TestBed.tick();
    expect(store.memory()).toBeNull();
    history().flush({ data: { courseId: 'jee', messages: [{ role: 'user', content: 'New question' }], memory: note } });
    store.updateMemory(note, true);
    const clear = http.expectOne(req => req.method === 'DELETE' && req.url.endsWith('/memory'));
    expect(clear.request.body).toEqual({ courseId: 'jee', revision: 1 });
    expect(store.history()).toHaveLength(1);
    clear.flush({ data: { ...note, revision: 2, topic: '' } });
    expect(store.history()).toEqual([]);
    expect(store.memory()?.topic).toBe('');
    http.verify();
  });
});
