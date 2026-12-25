import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';
import { authStore } from '../../features/auth/store/auth.store';

export const AuthInterceptor: HttpInterceptorFn = (request, next) => {
  const url = new URL(request.url, window.location.origin);
  const backendOrigin = new URL(BASE_BACKEND_URL, window.location.origin).origin;
  if (url.origin !== backendOrigin) return next(request);

  const store = inject(authStore);
  const isProtected = url.pathname.startsWith('/api/')
    && url.pathname !== '/api/learning-buddy/courses';
  const isLogout = url.pathname === '/auth/logout';
  const isAuth = url.pathname.startsWith('/auth/');
  if (!isProtected && !isAuth) return next(request);

  const token = store.accessToken();
  const version = store.sessionVersion();
  const authenticatedRequest = request.clone({
    withCredentials: true,
    ...(token && (isProtected || isLogout) ? { setHeaders: { Authorization: 'Bearer ' + token } } : {}),
  });

  return next(authenticatedRequest).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401 || !isProtected || !token || version !== store.sessionVersion()) {
        return throwError(() => error);
      }

      // A concurrent request may already have completed the refresh.
      const currentToken = store.accessToken();
      const refreshed = currentToken && currentToken !== token
        ? Promise.resolve(currentToken)
        : store.refreshAccessToken();

      return from(refreshed).pipe(
        catchError(refreshError => {
          if (version === store.sessionVersion()) store.expireSession();
          return throwError(() => refreshError);
        }),
        switchMap(newToken => {
          if (version !== store.sessionVersion()) return throwError(() => error);
          return next(authenticatedRequest.clone({ setHeaders: { Authorization: 'Bearer ' + newToken } })).pipe(
            catchError(retryError => {
              if (retryError.status === 401 && version === store.sessionVersion()) store.expireSession();
              return throwError(() => retryError);
            }),
          );
        }),
      );
    }),
  );
};
