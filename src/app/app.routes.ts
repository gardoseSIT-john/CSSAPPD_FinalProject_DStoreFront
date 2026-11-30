import { Routes } from '@angular/router';
import { adminGuard } from './components/admin-guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./components/main-page/main-page').then((m) => m.MainPage),
  },
  {
    path: 'product/:id',
    loadComponent: () =>
      import('./components/product-details-page/product-details-page').then(
        (m) => m.ProductDetailsPage,
      ),
  },
  {
    path: 'admin/login',
    loadComponent: () => import('./components/admin-login/admin-login').then((m) => m.AdminLogin),
  },
  {
    path: 'admin/register',
    loadComponent: () =>
      import('./components/admin-register/admin-register').then((m) => m.AdminRegister),
  },
  {
    // the admin panel: sidebar + one page at a time
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./components/admin-main-page/admin-main-page').then((m) => m.AdminMainPage),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./components/admin-dashboard/admin-dashboard').then((m) => m.AdminDashboard),
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./components/admin-db-view/admin-db-view').then((m) => m.AdminDbView),
      },
      {
        path: 'products/new',
        loadComponent: () =>
          import('./components/admin-add-product-panel/admin-add-product-panel').then(
            (m) => m.AdminAddProductPanel,
          ),
      },
      {
        path: 'products/:id/edit',
        loadComponent: () =>
          import('./components/admin-edit-product-panel/admin-edit-product-panel').then(
            (m) => m.AdminEditProductPanel,
          ),
      },
      {
        path: 'orders',
        loadComponent: () =>
          import('./components/admin-orders/admin-orders').then((m) => m.AdminOrders),
      },
      {
        path: 'finance',
        loadComponent: () =>
          import('./components/admin-finance/admin-finance').then((m) => m.AdminFinance),
      },
      {
        path: 'service-center',
        loadComponent: () =>
          import('./components/admin-service-center/admin-service-center').then(
            (m) => m.AdminServiceCenter,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
