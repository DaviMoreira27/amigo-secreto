import { Routes } from '@angular/router';
import { orgGuard } from './core/org.guard';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/landing/landing').then((m) => m.Landing) },
  { path: 'login', loadComponent: () => import('./pages/auth/login').then((m) => m.Login) },
  { path: 'cadastro', loadComponent: () => import('./pages/auth/register').then((m) => m.Register) },
  {
    path: 'grupos',
    canActivate: [orgGuard],
    loadComponent: () => import('./pages/groups/group-list').then((m) => m.GroupList),
  },
  {
    path: 'grupos/novo',
    canActivate: [orgGuard],
    loadComponent: () => import('./pages/groups/group-new').then((m) => m.GroupNew),
  },
  {
    path: 'grupos/:id',
    canActivate: [orgGuard],
    loadComponent: () => import('./pages/groups/group-detail').then((m) => m.GroupDetailPage),
  },
  {
    path: 'g/:token',
    loadComponent: () => import('./pages/participant/enter').then((m) => m.Enter),
  },
  {
    path: 'g/:token/eu',
    loadComponent: () => import('./pages/participant/reveal').then((m) => m.Reveal),
  },
  { path: '**', redirectTo: '' },
];
