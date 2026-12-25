import { computed, inject } from '@angular/core';
import { signalStore, withComputed } from '@ngrx/signals';
import { authStore } from '../../features/auth/store/auth.store';

// The authenticated profile has one source of truth. Consumers never retain
// the previous account's profile or start a competing profile request.
export const appStore = signalStore(
  { providedIn: 'root' },
  withComputed((_, auth = inject(authStore)) => ({
    isAuthenticated: auth.isAuthenticated,
    isLoading: auth.isLoading,
    appData: computed(() => auth.userData() ? { userDetails: auth.userData() } : null),
  })),
);
