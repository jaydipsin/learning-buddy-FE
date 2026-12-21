import { inject, Injectable, signal } from '@angular/core';
import { BASE_BACKEND_URL } from '../../../../enviroment/enviroment';
import { authStore } from '../../auth/store/auth.store';

@Injectable({
  providedIn: 'root',
})
export class ChatService {
  authStoreInstance = inject(authStore);
  currentResponse = signal('');

  async aiChatApi(message: string, onChunk: (text: string) => void) {
    try {
      const auth = this.authStoreInstance;
      const version = auth.sessionVersion();
      const token = auth.accessToken();
      if (!token) return;
      const send = (accessToken: string) => fetch(`${BASE_BACKEND_URL}/api/dashboard/chat-with-ai-mentor`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({ message }),
      });
      let response = await send(token);

      if (response.status === 401) {
        try {
          if (version !== auth.sessionVersion()) return;
          const current = auth.accessToken();
          const refreshed = current && current !== token ? current : await auth.refreshAccessToken();
          if (version !== auth.sessionVersion()) return;
          response = await send(refreshed);
        } catch (error) {
          if (version === auth.sessionVersion()) auth.expireSession();
          return;
        }
      }
      if (response.status === 401 && version === auth.sessionVersion()) auth.expireSession();
      if (!response.ok || version !== auth.sessionVersion()) return;

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Stream not supported');
      const decoder = new TextDecoder();
      let result = '';

      while (true) {
        const { done, value } = await reader?.read();
        if (done) break;
        if (version !== auth.sessionVersion()) {
          await reader.cancel();
          return;
        }

        // Convert the chunk to a string and append it
        const chunk = decoder.decode(value, { stream: true });
        result = chunk;

        // Update your UI state/Signal/Subject here in real-time
        this.currentResponse.set(result);
        onChunk(result);
      }
    } catch (error) {
      console.error('Error occurred:', error);
    }
  }
}
