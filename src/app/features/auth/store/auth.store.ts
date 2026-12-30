import { computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom, timeout } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { AuthService } from '../../../core/services/auth.service';
import { LocalStorageService } from '../../../core/services/local-storage.service';
import { ICompleteProfilePayload, ILoginPayload, IProfileUpdatePayload, Iregistrationpayload } from '../../../shared/models/auth.interface';
import { IUserProfile, Role, StudyStreak } from '../../../shared/models/global.interface';

interface AuthState {
  accessToken: string | null;
  userData: IUserProfile | null;
  pendingEmail: string;
  sessionVersion: number;
  isLoading: boolean;
  courses: { _id: string; name: string }[];
  coursesLoading: boolean;
  formError: string;
}

const initialState: AuthState = {
  accessToken: null,
  userData: null,
  pendingEmail: '',
  sessionVersion: 0,
  isLoading: false,
  courses: [],
  coursesLoading: false,
  formError: '',
};

function errorMessage(error: unknown, fallback: string): string {
  const message = (error as { error?: { message?: unknown } })?.error?.message;
  return typeof message === 'string' && message ? message : fallback;
}

// The backend verifies JWT signatures. Reading the subject here only prevents
// retrying a previous account's request with a different account's new token.
function tokenClaims(token: string): { _id?: string; sid?: string } {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload));
  } catch {
    return {};
  }
}

async function withSessionLock<T>(action: () => Promise<T>): Promise<T> {
  return navigator.locks
    ? await navigator.locks.request('learning-buddy-auth-session', action)
    : action();
}

export const authStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ accessToken, userData }) => ({
    isAuthenticated: computed(() => Boolean(accessToken() && userData())),
    destination: computed(() => {
      const user = userData();
      if (!accessToken() || !user) return '/auth';
      if (user.role?.toUpperCase() === Role.Admin) return '/admin/dashboard';
      if (!user.role || !user.course?.length) return '/auth/complete-profile';
      return '/student/dashboard';
    }),
  })),
  withMethods((store, auth = inject(AuthService), storage = inject(LocalStorageService), router = inject(Router)) => {
    let refreshInFlight: Promise<string> | undefined;
    let restoration: Promise<boolean> | undefined;
    let restorationAttempted = false;

    function setPendingEmail(email: string) {
      storage.savePendingEmail(email);
      patchState(store, { pendingEmail: email });
    }

    function clearSession() {
      restorationAttempted = true;
      patchState(store, {
        accessToken: null,
        userData: null,
        sessionVersion: store.sessionVersion() + 1,
      });
      setPendingEmail('');
      storage.clearUserData();
    }

    function refreshAccessToken(): Promise<string> {
      if (refreshInFlight) return refreshInFlight;
      const version = store.sessionVersion();
      const previousToken = store.accessToken();
      const previousClaims = tokenClaims(previousToken || '');
      const owner = store.userData()?.id || previousClaims._id;
      const request = withSessionLock(async () => {
        if (version !== store.sessionVersion()) throw new Error('Session changed');
        return firstValueFrom(auth.refreshToken().pipe(timeout(20_000)));
      }).then(response => {
        const token = response.data?.accessToken;
        if (!token || version !== store.sessionVersion()) throw new Error('Session changed');
        const claims = tokenClaims(token);
        if ((owner && owner !== claims._id) || (previousClaims.sid && previousClaims.sid !== claims.sid)) {
          throw new Error('Account changed in another tab');
        }
        patchState(store, { accessToken: token });
        return token;
      });
      refreshInFlight = request;
      void request.finally(() => {
        if (refreshInFlight === request) refreshInFlight = undefined;
      }).catch(() => {});
      return request;
    }

    async function loadAuthenticatedProfile(token: string, version: number) {
      if (!token || version !== store.sessionVersion()) throw new Error('Session changed');
      patchState(store, { accessToken: token });
      const user = await firstValueFrom(auth.getProfile().pipe(timeout(20_000)));
      if (version !== store.sessionVersion()) throw new Error('Session changed');
      if (!user?.id || user.isUserVerified !== true || tokenClaims(store.accessToken() || '')._id !== user.id) {
        throw new Error('Invalid user profile');
      }
      patchState(store, { userData: user });
      restorationAttempted = true;
      setPendingEmail('');
    }

    return {
      initializePendingEmail: () => patchState(store, { pendingEmail: storage.getPendingEmail() }),
      applyStudyStreak(progress: StudyStreak) {
        const user = store.userData();
        if (user) patchState(store, { userData: { ...user, streak: progress.days, studyStreak: progress } });
      },
      clearFormError: () => patchState(store, { formError: '' }),
      clearUserData: clearSession,
      refreshAccessToken,
      loadAuthenticatedProfile,
      setPendingEmail,
      restoreSession(force = false): Promise<boolean> {
        if (restoration) return restoration;
        if (restorationAttempted && !force) return Promise.resolve(store.isAuthenticated());
        restorationAttempted = true;
        const version = store.sessionVersion();
        restoration = refreshAccessToken()
          .then(token => loadAuthenticatedProfile(token, version))
          .then(() => true)
          .catch(() => {
            if (version === store.sessionVersion()) patchState(store, { accessToken: null, userData: null });
            return false;
          })
          .finally(() => { restoration = undefined; });
        return restoration;
      },
      redirectToDashboard: () => router.navigateByUrl(store.destination(), { replaceUrl: true }),
      redirectToLogin: () => router.navigateByUrl('/auth', { replaceUrl: true }),
      expireSession() {
        clearSession();
        void router.navigateByUrl('/auth', { replaceUrl: true });
      },
    };
  }),
  withMethods((store, auth = inject(AuthService), toastr = inject(ToastrService)) => {
    async function runForm(action: () => Promise<void>, fallback: string) {
      if (store.isLoading()) return;
      patchState(store, { isLoading: true, formError: '' });
      try {
        await action();
      } catch (error) {
        patchState(store, { formError: errorMessage(error, fallback) });
      } finally {
        patchState(store, { isLoading: false });
      }
    }

    async function establishSession(token: string) {
      const version = store.sessionVersion();
      try {
        await store.loadAuthenticatedProfile(token, version);
      } catch (error) {
        if (version === store.sessionVersion()) store.clearUserData();
        throw error;
      }
      void store.redirectToDashboard();
    }

    return {
      register: (payload: Iregistrationpayload) => runForm(async () => {
        const response = await firstValueFrom(auth.register(payload));
        store.setPendingEmail(response.data.userData.email || payload.email);
      }, 'Registration failed. Please try again.'),

      login: (payload: ILoginPayload) => runForm(async () => {
        const response = await withSessionLock(() => firstValueFrom(auth.login(payload)));
        if (!response.data.accessToken) {
          store.setPendingEmail(response.data.userData.email || payload.email);
          return;
        }
        await establishSession(response.data.accessToken);
      }, 'Sign-in failed. Please try again.'),

      verifyOtp: (payload: { email: string; otp: string }) => runForm(async () => {
        const response = await withSessionLock(() => firstValueFrom(auth.verifyOtp(payload.email, payload.otp)));
        await establishSession(response.data.accessToken);
      }, 'Could not verify the code. Try again.'),

      resendOtp: (email: string) => runForm(async () => {
        await firstValueFrom(auth.resendOtp(email));
        toastr.success('Check your email for a new verification code.');
      }, 'Could not resend the code. Try again.'),

      async getAllCourses() {
        if (store.coursesLoading()) return;
        patchState(store, { coursesLoading: true, formError: '' });
        try {
          const response = await firstValueFrom(auth.getAllCourses());
          patchState(store, { courses: response.courses });
        } catch (error) {
          patchState(store, { formError: errorMessage(error, 'Could not load the courses. Try again.') });
        } finally {
          patchState(store, { coursesLoading: false });
        }
      },

      completeProfile: (payload: ICompleteProfilePayload) => runForm(async () => {
        const version = store.sessionVersion();
        await firstValueFrom(auth.completeProfile(payload));
        await store.loadAuthenticatedProfile(store.accessToken() || '', version);
        toastr.success('Profile completed successfully');
        void store.redirectToDashboard();
      }, 'Failed to complete your profile. Please try again.'),

      updateProfile: (payload: IProfileUpdatePayload) => runForm(async () => {
        const version = store.sessionVersion();
        const response = await firstValueFrom(auth.updateProfile(payload));
        await store.loadAuthenticatedProfile(store.accessToken() || '', version);
        toastr.success(response.message);
      }, 'Failed to update your profile. Please try again.'),

      logOut: () => runForm(async () => {
        try {
          await withSessionLock(() => firstValueFrom(auth.logout().pipe(timeout(20_000))));
          toastr.success('Signed out successfully.');
        } catch (error) {
          toastr.error(errorMessage(error, 'Server sign-out failed. Please try again when connected.'));
        } finally {
          store.clearUserData();
          void store.redirectToLogin();
        }
      }, 'Could not sign out.'),
    };
  }),
  withHooks({ onInit: store => store.initializePendingEmail() }),
);
