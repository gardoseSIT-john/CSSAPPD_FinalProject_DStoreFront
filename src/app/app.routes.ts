import { Routes } from '@angular/router';

import { MainPage } from './components/shop-window/main-page';
import { NotFoundPage } from './components/app-shell/not-found-page';
import { adminGuard } from './components/admin-access/admin-guard';

export const routes: Routes = [
  // Public pages
  { path: '', component: MainPage, title: 'PITSTOP' }, // also handles /?tag=...&q=...
  {
    path: 'product/:id',
    title: 'Product · PITSTOP',
    loadComponent: () =>
      import('./components/product-details/product-details-page').then((m) => m.ProductDetailsPage),
  },
  {
    path: 'cart',
    title: 'Cart · PITSTOP',
    loadComponent: () => import('./components/cart/cart-page').then((m) => m.CartPage),
  },
  {
    path: 'order-confirmation/:ref',
    title: 'Order placed · PITSTOP',
    loadComponent: () =>
      import('./components/checkout/order-confirmation-page').then((m) => m.OrderConfirmationPage),
  },
  {
    path: 'track',
    title: 'Track order · PITSTOP',
    loadComponent: () => import('./components/checkout/track-order-page').then((m) => m.TrackOrderPage),
  },

  // Admin login stays outside the guard. It must come before the 'admin' group.
  {
    path: 'admin/login',
    title: 'Admin login · PITSTOP',
    loadComponent: () =>
      import('./components/admin-access/admin-login-page').then((m) => m.AdminLoginPage),
  },

  // Everything else under /admin is a lazy-loaded group behind the guard.
  // canMatch runs before the group downloads, so logged-out visitors never get the admin files.
  {
    path: 'admin',
    canMatch: [adminGuard],
    loadChildren: () => import('./components/admin-shell/admin.routes').then((m) => m.ADMIN_ROUTES),
  },

  // Unknown URLs
  { path: '**', component: NotFoundPage, title: 'Page not found · PITSTOP' },
];
