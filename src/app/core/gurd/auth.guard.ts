import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { authStore } from '../../features/auth/store/auth.store';

export const authGuard: CanActivateFn = async (_route, state) => {
  const store = inject(authStore);
  const router = inject(Router);
  if (!await store.restoreSession()) return router.parseUrl('/auth');
  const destination = store.destination();
  if (destination === '/auth/complete-profile') return router.parseUrl(destination);
  if (state.url.startsWith('/admin/') && destination !== '/admin/dashboard') return router.parseUrl(destination);
  if (state.url.startsWith('/student/') && destination === '/admin/dashboard') return router.parseUrl(destination);
  return true;
};

export const restrictLoginGuard: CanActivateFn = async (route) => {
  const store = inject(authStore);
  const router = inject(Router);
  const oauthCallback = route.queryParamMap.get('oauth') === 'success';
  if (await store.restoreSession(oauthCallback)) return router.parseUrl(store.destination());
  if (oauthCallback) return router.createUrlTree(['/auth'], { queryParams: { error: 'google_auth_failed' } });
  return true;
};

export const completeProfileGuard: CanActivateFn = async () => {
  const store = inject(authStore);
  const router = inject(Router);
  if (!await store.restoreSession()) return router.parseUrl('/auth');
  return store.destination() === '/auth/complete-profile' || router.parseUrl(store.destination());
};
