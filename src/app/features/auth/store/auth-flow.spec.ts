import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { BASE_BACKEND_URL } from '../../../../enviroment/enviroment';
import { AuthInterceptor } from '../../../core/interceptors/auth.interceptor';
import { authGuard } from '../../../core/gurd/auth.guard';
import { authStore } from './auth.store';

const profile = {
  id: 'student-id', email: 'student@example.com', userName: 'Student', role: 'student',
  isUserVerified: true, course: [{ id: 'course-id', name: 'NEET' }],
};
const token = (id = profile.id, suffix = 'first') => 'header.' + btoa(JSON.stringify({ _id: id, sid: 'session-id' })) + '.' + suffix;
const credentials = { email: profile.email, password: 'password123' };

describe('Authenticated session', () => {
  let store: InstanceType<typeof authStore>;
  let http: HttpTestingController;
  let client: HttpClient;

  beforeEach(() => {
    sessionStorage.clear();
    // Node 26 exposes an optional localStorage global, which can shadow jsdom's.
    const persisted = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => persisted.get(key) ?? null,
      setItem: (key: string, value: string) => persisted.set(key, value),
      removeItem: (key: string) => persisted.delete(key),
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([AuthInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    store = TestBed.inject(authStore);
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });

  afterEach(() => {
    http?.verify();
    vi.unstubAllGlobals();
  });

  function request(path: string) {
    return http.expectOne(BASE_BACKEND_URL + path);
  }

  async function signIn(user = profile) {
    const login = store.login(credentials);
    const post = request('/auth/login');
    expect(post.request.withCredentials).toBe(true);
    expect(post.request.headers.has('Authorization')).toBe(false);
    post.flush({ data: { userData: user, accessToken: token() } });
    await vi.waitFor(() => {
      const get = request('/api/user/profile');
      expect(get.request.headers.get('Authorization')).toBe('Bearer ' + token());
      get.flush({ data: { userData: user } });
    });
    await login;
  }

  it('only authenticates after retrieving the verified server profile and never persists a JWT', async () => {
    await signIn();
    expect(store.isAuthenticated()).toBe(true);
    expect(store.destination()).toBe('/student/dashboard');
    expect(window.localStorage.getItem('learningBuddyUserData')).toBeNull();
  });

  it('routes users without courses to profile completion', async () => {
    await signIn({ ...profile, course: [] });
    expect(store.destination()).toBe('/auth/complete-profile');
  });

  it('does not allow a student to enter an admin route', async () => {
    await signIn();
    const result = await TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/admin/dashboard' } as RouterStateSnapshot));
    expect((result as UrlTree).toString()).toBe('/student/dashboard');
  });

  it('leaves invalid credentials on the login form without refreshing', async () => {
    const login = store.login(credentials);
    request('/auth/login').flush({ message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });
    await login;
    expect(store.formError()).toBe('Invalid credentials');
    expect(store.isAuthenticated()).toBe(false);
    http.expectNone(BASE_BACKEND_URL + '/auth/refresh');
  });

  it('resends OTP without re-registering and verifies with a server profile', async () => {
    const login = store.login(credentials);
    request('/auth/login').flush({ data: { userData: { ...profile, isUserVerified: false }, accessToken: null } });
    await login;
    expect(store.pendingEmail()).toBe(profile.email);
    expect(store.isAuthenticated()).toBe(false);
    const resend = store.resendOtp(profile.email);
    const otpRequest = request('/auth/resend-otp');
    expect(otpRequest.request.body).toEqual({ email: profile.email });
    otpRequest.flush({ message: 'Code sent' });
    await resend;
    const verify = store.verifyOtp({ email: profile.email, otp: '123456' });
    request('/auth/verify-otp').flush({ data: { accessToken: token() } });
    await vi.waitFor(() => request('/api/user/profile').flush({ data: { userData: profile } }));
    await verify;
    expect(store.pendingEmail()).toBe('');
    expect(store.isAuthenticated()).toBe(true);
  });

  it('restores an OAuth or reloaded session with the HttpOnly-cookie refresh endpoint', async () => {
    const restored = store.restoreSession(true);
    const refresh = request('/auth/refresh');
    expect(refresh.request.withCredentials).toBe(true);
    expect(refresh.request.headers.has('Authorization')).toBe(false);
    refresh.flush({ data: { accessToken: token() } });
    await vi.waitFor(() => request('/api/user/profile').flush({ data: { userData: profile } }));
    expect(await restored).toBe(true);
  });

  it('refreshes concurrent 401s once and retries both requests with the new token', async () => {
    await signIn();
    const first = firstValueFrom(client.get(BASE_BACKEND_URL + '/api/test/first'));
    const second = firstValueFrom(client.get(BASE_BACKEND_URL + '/api/test/second'));
    request('/api/test/first').flush({}, { status: 401, statusText: 'Unauthorized' });
    request('/api/test/second').flush({}, { status: 401, statusText: 'Unauthorized' });
    const refreshedToken = token(profile.id, 'next');
    request('/auth/refresh').flush({ data: { accessToken: refreshedToken } });
    await vi.waitFor(() => {
      const retried = http.match(req => req.url.includes('/api/test/'));
      expect(retried).toHaveLength(2);
      for (const retry of retried) {
        expect(retry.request.headers.get('Authorization')).toBe('Bearer ' + refreshedToken);
        retry.flush({ ok: true });
      }
    });
    expect(await Promise.all([first, second])).toEqual([{ ok: true }, { ok: true }]);
  });

  it('rejects all queued requests if refresh fails and clears the session', async () => {
    await signIn();
    const first = firstValueFrom(client.get(BASE_BACKEND_URL + '/api/test/first'));
    const second = firstValueFrom(client.get(BASE_BACKEND_URL + '/api/test/second'));
    const results = Promise.allSettled([first, second]);
    request('/api/test/first').flush({}, { status: 401, statusText: 'Unauthorized' });
    request('/api/test/second').flush({}, { status: 401, statusText: 'Unauthorized' });
    request('/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect((await results).map(result => result.status)).toEqual(['rejected', 'rejected']);
    expect(store.isAuthenticated()).toBe(false);
  });

  it('does not replay an old account request when another account refreshes the shared cookie', async () => {
    await signIn();
    const pending = firstValueFrom(client.get(BASE_BACKEND_URL + '/api/test/first'));
    const result = Promise.allSettled([pending]);
    request('/api/test/first').flush({}, { status: 401, statusText: 'Unauthorized' });
    request('/auth/refresh').flush({ data: { accessToken: token('other-account') } });
    expect((await result)[0].status).toBe('rejected');
    expect(store.isAuthenticated()).toBe(false);
  });

  it('does not send credentials to unrelated origins and logs out with server credentials', async () => {
    await signIn();
    const external = firstValueFrom(client.get('https://example.invalid/api/test'));
    const thirdParty = http.expectOne('https://example.invalid/api/test');
    expect(thirdParty.request.headers.has('Authorization')).toBe(false);
    expect(thirdParty.request.withCredentials).toBe(false);
    thirdParty.flush({});
    await external;
    const logout = store.logOut();
    const post = request('/auth/logout');
    expect(post.request.withCredentials).toBe(true);
    expect(post.request.headers.get('Authorization')).toBe('Bearer ' + token());
    post.flush({ message: 'Logged out' });
    await logout;
    expect(store.accessToken()).toBeNull();
    expect(store.userData()).toBeNull();
  });
});
