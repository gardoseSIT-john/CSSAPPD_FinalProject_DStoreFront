import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { AuthService } from './auth.service';

/**
 * Temporary links between the admin pages.
 * Step 6 replaces this with the sidebar layout.
 */
@Component({
  selector: 'app-admin-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="bar" aria-label="Admin">
      <span class="kicker">Seller center</span>
      <a routerLink="/admin/products" routerLinkActive="on" ariaCurrentWhenActive="page">Products</a>
      <a routerLink="/admin/orders" routerLinkActive="on" ariaCurrentWhenActive="page">Orders</a>
      <a routerLink="/">View shop</a>
      <button type="button" (click)="auth.logout()">Log out</button>
    </nav>
  `,
  styles: `
    .bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 26px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--line);
    }
    .kicker { margin: 0 12px 0 0; }
    a,
    button {
      padding: 7px 14px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: none;
      color: var(--muted);
      font-family: var(--mono);
      font-size: 0.66rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      text-decoration: none;
      cursor: pointer;
    }
    a:hover,
    button:hover { border-color: #fff; color: #fff; }
    a.on { border-color: #fff; background: #fff; color: #000; }
    button { margin-left: auto; }
  `,
})
export class AdminNav {
  protected readonly auth = inject(AuthService);
}
