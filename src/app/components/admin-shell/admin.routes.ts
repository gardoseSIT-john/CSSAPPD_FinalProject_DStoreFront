import { Routes } from '@angular/router';

import { AdminLayout } from './admin-layout';

// Loaded only when a logged-in admin opens /admin/... (lazy group from app.routes.ts).
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminLayout,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Dashboard · PITSTOP Admin',
        loadComponent: () => import('../admin-dashboard/admin-dashboard').then((m) => m.AdminDashboard),
      },
      {
        path: 'products',
        title: 'Products · PITSTOP Admin',
        loadComponent: () => import('../admin-products/admin-products-page').then((m) => m.AdminProductsPage),
      },
      {
        path: 'orders',
        title: 'Orders · PITSTOP Admin',
        loadComponent: () => import('../admin-orders/admin-orders-page').then((m) => m.AdminOrdersPage),
      },
      {
        path: 'finance',
        title: 'Finance · PITSTOP Admin',
        loadComponent: () => import('../admin-finance/admin-finance').then((m) => m.AdminFinance),
      },
      {
        path: 'settings',
        title: 'Settings · PITSTOP Admin',
        loadComponent: () => import('../admin-settings/admin-settings').then((m) => m.AdminSettings),
      },
      {
        path: 'service-center',
        title: 'Service Center · PITSTOP Admin',
        loadComponent: () =>
          import('../admin-service-center/admin-service-center').then((m) => m.AdminServiceCenter),
      },
      { path: '**', redirectTo: '' },
    ],
  },
];
