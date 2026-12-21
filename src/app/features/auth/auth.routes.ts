import { Routes } from '@angular/router';
import { completeProfileGuard, restrictLoginGuard } from '../../core/gurd/auth.guard';

export const AUTH_ROUTES: Routes = [
  {
    path: '',
    canActivate: [restrictLoginGuard],
    loadComponent: () => import('./component/register/register').then(m => m.Register),
  },
  {
    path: 'complete-profile',
    title: 'Complete Profile',
    canActivate: [completeProfileGuard],
    loadComponent: () => import('../complete-profile/complete-profile').then(m => m.CompleteProfile),
  },
  {
    path: 'reset-password',
    title: 'Reset Password',
    loadComponent: () => import('./component/reset-password/reset-password').then(m => m.ResetPassword),
  },
];
