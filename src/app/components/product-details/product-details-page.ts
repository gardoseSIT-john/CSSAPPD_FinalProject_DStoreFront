import { CurrencyPipe, NgOptimizedImage } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { NotFoundPage } from '../app-shell/not-found-page';
import { CartService } from '../cart/cart.service';
import { cloudinaryUrl } from '../shop-window/cloudinary-image';
import { CURRENCY_CODE } from '../shop-window/currency';
import { Product } from '../shop-window/product.model';
import { ProductService } from '../shop-window/product.service';

@Component({
  selector: 'app-product-details-page',
  imports: [NgOptimizedImage, CurrencyPipe, RouterLink, NotFoundPage],
  template: `
    @if (notFound()) {
      <app-not-found-page />
    } @else {
      <main>
        <p><a routerLink="/">&larr; Back to the shop</a></p>

        @if (error()) {
          <p role="alert">{{ error() }}</p>
          <button type="button" (click)="load(id())">Retry</button>
        } @else if (product(); as p) {
          <h1>{{ p.name }}</h1>

          <div class="layout">
            <section aria-label="Pictures">
              <img class="main" [ngSrc]="mainImage()" width="900" height="1200" priority [alt]="p.name" />

              @if (p.images.length > 1) {
                <ul class="thumbs">
                  @for (image of p.images; track image; let i = $index) {
                    <li>
                      <button
                        type="button"
                        [attr.aria-label]="'Show picture ' + (i + 1) + ' of ' + p.images.length"
                        [attr.aria-pressed]="i === selected()"
                        (click)="selected.set(i)"
                      >
                        <img [ngSrc]="thumbnail(image)" width="80" height="107" alt="" />
                      </button>
                    </li>
                  }
                </ul>
              }
            </section>

            <section aria-label="Details">
              <p class="price">{{ p.price | currency: currencyCode : 'symbol-narrow' }}</p>
              <p>Size: {{ p.size }}</p>

              @if (p.status !== 'available') {
                <p class="unavailable" role="status">No longer available</p>
              }

              @if (p.description) {
                <p class="description">{{ p.description }}</p>
              }

              @if (p.tags.length > 0) {
                <p>
                  Tags:
                  @for (tag of p.tags; track tag; let last = $last) {
                    <a routerLink="/" [queryParams]="{ tag }">{{ tag }}</a>@if (!last) {, }
                  }
                </p>
              }

              @if (p.status !== 'available') {
                <button type="button" disabled>Add to cart</button>
              } @else {
                <!-- aria-disabled (not disabled) keeps the button focusable after it is pressed. -->
                <button type="button" [attr.aria-disabled]="inCart()" (click)="addToCart(p)">
                  {{ inCart() ? 'In cart' : 'Add to cart' }}
                </button>
                @if (inCart()) {
                  <a class="view-cart" routerLink="/cart">View cart</a>
                }
              }

              <!-- Announces the result of pressing Add to cart. -->
              <p role="status">{{ notice() }}</p>
            </section>
          </div>
        } @else {
          <p role="status">Loading…</p>
        }
      </main>
    }
  `,
  styles: `
    .layout {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 1.5rem;
    }
    .main { width: 100%; height: auto; display: block; }
    .thumbs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0.75rem 0 0;
      padding: 0;
      list-style: none;
    }
    .thumbs button { padding: 0; border: 2px solid transparent; background: none; cursor: pointer; }
    .thumbs button[aria-pressed='true'] { border-color: #1f3864; }
    .price { font-size: 1.5rem; font-weight: 600; margin: 0 0 0.5rem; }
    .unavailable { color: #b00020; font-weight: 600; }
    .description { white-space: pre-line; }
    button[aria-disabled='true'] { opacity: 0.6; cursor: default; }
    .view-cart { margin-left: 0.75rem; }
  `,
})
export class ProductDetailsPage {
  private readonly shop = inject(ProductService);
  private readonly cart = inject(CartService);

  /** Filled from the :id in /product/:id. */
  readonly id = input<string>();

  protected readonly currencyCode = CURRENCY_CODE;

  protected readonly product = signal<Product | null>(null);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly selected = signal(0);
  protected readonly notice = signal('');

  /** The large picture, sized for this page. */
  protected readonly mainImage = computed(() => {
    const p = this.product();
    return p ? cloudinaryUrl(p.images[this.selected()] ?? p.images[0], 900) : '';
  });

  /** True when this item is already in the cart. */
  protected readonly inCart = computed(() => {
    const p = this.product();
    return p !== null && this.cart.has(p._id);
  });

  constructor() {
    // Loads when the page opens, and again if the id in the address changes.
    toObservable(this.id)
      .pipe(takeUntilDestroyed())
      .subscribe((id) => void this.load(id));
  }

  protected thumbnail(url: string): string {
    return cloudinaryUrl(url, 120);
  }

  protected addToCart(product: Product): void {
    if (this.inCart()) return; // already in the cart, so a second press does nothing
    this.cart.add(product._id);
    this.notice.set(`Added ${product.name} to your cart.`);
  }

  protected async load(id: string | undefined): Promise<void> {
    this.product.set(null);
    this.notFound.set(false);
    this.error.set(null);
    this.selected.set(0);
    this.notice.set('');

    if (!id) {
      this.notFound.set(true);
      return;
    }

    try {
      this.product.set(await this.shop.getOne(id));
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 404) {
        this.notFound.set(true);
      } else {
        this.error.set('Could not load this item. Check your connection and try again.');
      }
    }
  }
}
