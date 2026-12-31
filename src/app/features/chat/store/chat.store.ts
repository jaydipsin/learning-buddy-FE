import { computed, effect, inject, untracked } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { Subscription } from 'rxjs';
import { authStore } from '../../auth/store/auth.store';
import { ChatService, ChatRequest, ChatTurn, ReviewReference, ChatMemory } from '../service/chat.service';

interface ChatState {
  history: ChatTurn[];
  pending: ChatRequest | null;
  reply: string;
  loading: boolean;
  restoring: boolean;
  error: string;
  limited: boolean;
  memory: ChatMemory | null;
  saving: boolean;
  memoryError: string;
}

const initial: ChatState = {
  history: [], pending: null, reply: '', loading: false, restoring: false, error: '', limited: false,
  memory: null, saving: false, memoryError: '',
};

export const ChatStore = signalStore(
  { providedIn: 'root' },
  withState(initial),
  withComputed((_, auth = inject(authStore)) => ({
    course: computed(() => auth.userData()?.course.find(c => c.isCurrentlyActive)),
    session: computed(() => auth.sessionVersion()),
  })),
  withMethods((store, service = inject(ChatService)) => {
    let controller: AbortController | undefined;
    let restore: Subscription | undefined;

    async function send(request: ChatRequest) {
      if (store.loading() || store.restoring() || store.saving()) return;
      const current = new AbortController();
      controller = current;
      patchState(store, { pending: request, loading: true, error: '', reply: '', limited: false });
      const timer = setTimeout(() => current.abort(), 40_000);
      try {
        const result = await service.reply(request, current.signal, reply => {
          if (controller === current) patchState(store, { reply });
        });
        if (controller !== current) return;
        const question = request.review ? 'Question ' + request.review.number + ' · ' + request.message : request.message;
        const history: ChatTurn[] = [...store.history(), { role: 'user', content: question },
          { role: 'assistant', content: result.answer }];
        patchState(store, { history: history.slice(-6), pending: null, reply: '', limited: result.limited,
          memory: result.memory ?? store.memory() });
      } catch (error) {
        if (controller !== current) return;
        const message = current.signal.aborted ? 'The reply took too long. Please try again.'
          : error instanceof Error && error.name === 'Error' ? error.message : 'Check your connection and try again.';
        patchState(store, { error: message });
      } finally {
        clearTimeout(timer);
        if (controller === current) {
          controller = undefined;
          patchState(store, { loading: false });
        }
      }
    }

    return {
      reset() {
        restore?.unsubscribe();
        controller?.abort();
        controller = undefined;
        patchState(store, initial);
        const courseId = store.course()?.id;
        if (!courseId) return;
        patchState(store, { restoring: true });
        restore = service.history().subscribe({
          next: ({ data }) => patchState(store, {
            history: data?.courseId === courseId ? data.messages : [], restoring: false,
            memory: data?.courseId === courseId ? data.memory : null,
          }),
          error: () => patchState(store, { restoring: false, error: 'Couldn’t load recent messages. You can still ask a question.' }),
        });
      },
      updateMemory(draft: ChatMemory, clear: boolean) {
        const courseId = store.course()?.id;
        if (!courseId || store.saving() || store.loading() || store.restoring()) return;
        patchState(store, { saving: true, memoryError: '' });
        restore = service.updateMemory(courseId, draft, clear).subscribe({
          next: ({ data }) => {
            if (clear) patchState(store, initial);
            patchState(store, { memory: data, saving: false });
          },
          error: error => patchState(store, { saving: false,
            memoryError: error.error?.message || 'Couldn’t save memory. Try again.' }),
        });
      },
      clearMemoryError() {
        patchState(store, { memoryError: '' });
      },
      ask(message: string, review?: ReviewReference) {
        const courseId = store.course()?.id;
        if (courseId && message.trim()) return send({ message: message.trim(), courseId, review });
        return;
      },
      retry() {
        const request = store.pending();
        if (request) return send(request);
        return;
      },
      stop() {
        controller?.abort();
        controller = undefined;
        patchState(store, { loading: false, error: 'Reply stopped.' });
      },
    };
  }),
  withHooks({
    onInit(store) {
      effect(() => {
        store.session();
        store.course()?.id;
        untracked(() => store.reset());
      });
    },
  }),
);
