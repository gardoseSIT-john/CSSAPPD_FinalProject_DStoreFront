import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../admin-access/auth.service';
import { CartService } from '../cart/cart.service';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink],
  template: `
    <header>
      <nav aria-label="Main">
        <a class="brand" routerLink="/">D's Storefront</a>

        <!-- Space reserved for a future search bar. -->
        <div class="search-slot"></div>

        @if (auth.isLoggedIn()) {
          <span class="admin-label">Admin mode</span>
          <a routerLink="/" [queryParams]="{ add: 1 }">Add product</a>
          <a routerLink="/admin/orders">Orders</a>
          <button type="button" (click)="auth.logout()">Log out</button>
        }

        <a class="cart" routerLink="/cart" [attr.aria-label]="cartLabel()">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
            <path
              fill="currentColor"
              d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96a2 2 0 0 0 2 2h12v-2H7.42a.25.25 0 0 1-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49A1 1 0 0 0 20 4H5.21l-.94-2H1zm16 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"
            />
          </svg>
          <span>Cart</span>
          @if (cart.count() > 0) {
            <span class="badge" aria-hidden="true">{{ cart.count() }}</span>
          }
        </a>
      </nav>
    </header>
  `,
  styles: `
    nav {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 0.75rem 1rem;
      border-bottom: 1px solid #d0d0d0;
    }
    .brand { font-weight: 700; font-size: 1.15rem; color: inherit; text-decoration: none; }
    .search-slot { flex: 1; }
    .cart { display: inline-flex; align-items: center; gap: 0.35rem; color: inherit; text-decoration: none; }
    .badge {
      min-width: 1.25rem;
      padding: 0 0.35rem;
      border-radius: 999px;
      background: #1f3864;
      color: #fff;
      font-size: 0.8rem;
      line-height: 1.25rem;
      text-align: center;
    }
    .admin-label { font-size: 0.9rem; }
  `,
})
export class Navbar {
  protected readonly auth = inject(AuthService);
  protected readonly cart = inject(CartService);

  protected readonly cartLabel = computed(() => {
    const count = this.cart.count();
    if (count === 0) return 'Cart, empty';
    return `Cart, ${count} ${count === 1 ? 'item' : 'items'}`;
  });
}
