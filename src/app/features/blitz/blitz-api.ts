import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { io } from 'socket.io-client';
import { map, timeout } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';
import { BlitzState } from './blitz-state';

@Injectable({ providedIn: 'root' })
export class BlitzApi {
  private readonly http = inject(HttpClient);
  private readonly url = BASE_BACKEND_URL + '/api/blitz';

  configuration(courseId: string) {
    return this.http.get<{ success: boolean; data: { courseId: string; durations: number[]; questionCount: number } }>(
      this.url + '/configuration', { params: { courseId } },
    ).pipe(timeout(10000), map(({ success, data }) => {
      if (!success || data?.courseId !== courseId) throw new Error('Course configuration unavailable.');
      return data.durations.filter(seconds => Number.isFinite(seconds) && seconds > 0);
    }));
  }

  snapshot(matchId?: string, result = false) {
    const path = matchId ? '/matches/' + encodeURIComponent(matchId) + (result ? '/result' : '') : '/state';
    return this.http.get<{ success: boolean; data: BlitzState }>(this.url + path).pipe(
      timeout(10000), map(({ success, data }) => {
        if (!success || !data || (matchId && data.matchId !== matchId)) throw new Error('Match unavailable.');
        return data;
      }),
    );
  }

  socket(token: () => string | null) {
    return io(BASE_BACKEND_URL + '/blitz', {
      transports: ['websocket'], autoConnect: false, forceNew: true,
      auth: callback => callback({ token: token() }),
    });
  }
}
