import { Component, inject, input, signal } from '@angular/core';

import { AuthService } from '../admin-access/auth.service';
import { ProductPanel } from '../product-panel/product-panel';
import { ProductCell } from './product-cell';
import { ProductService } from './product.service';

@Component({
  selector: 'app-main-page',
  imports: [ProductCell, ProductPanel],
  template: `
    <main>
      <h1>Shop</h1>

      <!-- Temporary: shows the ?tag= value until the tag filter exists (Feature 6). -->
      <p>Tag in the URL: {{ tag() ?? 'none' }}</p>

      @if (auth.isLoggedIn()) {
        <section aria-label="Admin controls">
          <p>Admin mode</p>
          <button type="button" (click)="panelOpen.set(true)">Add product</button>
          <!-- Temporary until the navbar arrives in Feature 7. -->
          <button type="button" (click)="auth.logout()">Log out</button>
        </section>

        @if (panelOpen()) {
          <app-product-panel (closed)="panelOpen.set(false)" />
        }
      }

      @if (shop.error()) {
        <p role="alert">{{ shop.error() }}</p>
        <button type="button" (click)="shop.load()">Retry</button>
      } @else if (!shop.loaded()) {
        <p role="status">Loading…</p>
      } @else if (shop.products().length === 0) {
        <p>Nothing here yet.</p>
      } @else {
        <ul class="grid">
          @for (product of shop.products(); track product._id) {
            <li><app-product-cell [product]="product" /></li>
          }
        </ul>
      }
    </main>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 1rem;
      margin: 1rem 0;
      padding: 0;
      list-style: none;
    }
  `,
})
export class MainPage {
  protected readonly auth = inject(AuthService);
  protected readonly shop = inject(ProductService);

  // Filled from /?tag=... thanks to withComponentInputBinding().
  readonly tag = input<string>();

  protected readonly panelOpen = signal(false);

  constructor() {
    void this.shop.load();
  }
}
