import { Routes } from '@angular/router';
import { authGuard } from './core/gurd/auth.guard';
import { Layout } from './features/layout/layout';
import type { MockTest } from './features/mock-test/mock-test';

const loadBlitz = () => import('./features/blitz/blitz-page').then(c => c.BlitzPage);

export const routes: Routes = [
  {
    path: '',
    component: Layout,
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      {
        path: '',
        redirectTo: 'student/dashboard',
        pathMatch: 'full',
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/profile/profile').then(c => c.Profile),
        title: 'Profile',
      },
      {
        path: 'student/dashboard',
        loadComponent: () =>
          import('./features/dashboard/component/dashboard').then((c) => c.Dashboard),
        title: 'Dashboard',
      },
      {
        path: 'admin/dashboard',
        loadComponent: () =>
          import('./features/dashboard/component/dashboard').then((c) => c.Dashboard),
        title: 'Dashboard',
      },
      {
        path: 'student/analytics',
        loadComponent: () => import('./features/dashboard/component/dashboard').then(c => c.Dashboard),
        data: { analytics: true },
        title: 'Analytics',
      },
      {
        path: 'student/mock-test',
        loadComponent: () =>
          import('./features/generate-mocktest/generate-mocktest').then((c) => c.GenerateMockTest),
        title: 'Generate Mock Test',
      },
      {
        path: 'student/mock-test/attempt',
        canDeactivate: [(component: MockTest, _current, _state, next) =>
          next.url.startsWith('/auth') || component.confirmNavigation()],
        loadComponent: () =>
          import('./features/mock-test/mock-test').then((c) => c.MockTest),
        title: 'Mock Test Attempt',
      },
      {
        path: 'student/mock-test/result/:attemptId',
        loadComponent: () => import('./features/mock-test/attempt-review').then(c => c.AttemptReview),
        title: 'Test result',
      },
      {
        path: 'student/blitz',
        loadComponent: loadBlitz,
        title: 'Blitz',
        // Keep the live socket and timer mounted across match and result URLs.
        children: [
          { path: 'match/:matchId', title: 'Blitz match', children: [] },
          { path: 'result/:matchId', title: 'Blitz result', data: { resultPage: true }, children: [] },
        ],
      },
      {
        path: 'student/chat',
        loadComponent: () =>
          import('./features/chat/component/chat.component').then((c) => c.ChatComponent),
        title: 'AI Study Buddy',
      },
    ],
  },

  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then(r => r.AUTH_ROUTES),
  },
  {
    path: 'reset-password',
    loadComponent: () =>
      import('./features/auth/component/reset-password/reset-password').then((c) => c.ResetPassword),
    title: 'Reset Password',
  },
  {
    path: 'login',
    redirectTo: 'auth',
    pathMatch: 'full',
  },

  {
    path: '**',
    redirectTo: 'auth',
  },
];
