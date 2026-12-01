import { CurrencyPipe, NgOptimizedImage } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { NotFoundPage } from '../app-shell/not-found-page';
import { CartService } from '../cart/cart.service';
import { cloudinaryUrl } from '../shop-window/cloudinary-image';
import { CURRENCY_CODE } from '../shop-window/currency';
import { LOW_STOCK, MAX_PER_ORDER, Product } from '../shop-window/product.model';
import { QuantityPicker } from '../shop-window/quantity-picker';
import { ProductService } from '../shop-window/product.service';

@Component({
  selector: 'app-product-details-page',
  imports: [NgOptimizedImage, CurrencyPipe, RouterLink, NotFoundPage, QuantityPicker],
  template: `
    @if (notFound()) {
      <app-not-found-page />
    } @else {
      <main>
        <nav class="back wrap" aria-label="Breadcrumb">
          <a class="text-link" routerLink="/" fragment="shop">&larr; Back to shop</a>
        </nav>

        @if (error()) {
          <div class="state wrap" role="alert">
            <p>{{ error() }}</p>
            <button type="button" class="btn-ghost" (click)="load(id())">Retry</button>
          </div>
        } @else if (product(); as p) {
          <article class="details wrap">
            <section class="gallery" aria-label="Pictures">
              <img class="main" [ngSrc]="mainImage()" width="900" height="1125" priority [alt]="p.name" />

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
                        <img [ngSrc]="thumbnail(image)" width="72" height="90" alt="" />
                      </button>
                    </li>
                  }
                </ul>
              }
            </section>

            <section class="info" aria-label="Details">
              @if (p.tags.length > 0) {
                <p class="kicker">
                  @for (tag of p.tags; track tag; let last = $last) {
                    <a routerLink="/" [queryParams]="{ tag }" fragment="shop">{{ tag }}</a>@if (!last) { &middot; }
                  }
                </p>
              }
              <h1>{{ p.name }}</h1>
              <p class="price">{{ p.price | currency: currencyCode : 'symbol-narrow' }}</p>

              @if (p.stock <= 0) {
                <p class="stock out">Sold out</p>
              } @else if (p.stock <= lowStock) {
                <p class="stock few">Only {{ p.stock }} left</p>
              } @else {
                <p class="stock">{{ p.stock }} in stock</p>
              }

              <p class="label">Size</p>
              <ul class="sizes">
                <li>{{ p.size }}</li>
              </ul>

              @if (p.description) {
                <h2 class="label">Description</h2>
                <p class="description">{{ p.description }}</p>
              }

              @if (p.stock <= 0) {
                <button type="button" class="cta btn-solid" disabled>Sold out</button>
                <p class="fine">Check back soon. We restock often.</p>
              } @else {
                @if (canAddMore()) {
                  <p class="label">Quantity</p>
                  <div class="buy-row">
                    <app-quantity-picker
                      [value]="quantity()"
                      [max]="roomLeft()"
                      [label]="p.name"
                      (changed)="quantity.set($event)"
                    />
                    <span class="fine left">
                      {{ inCartCount() > 0 ? inCartCount() + ' already in your cart' : 'Up to ' + roomLeft() }}
                    </span>
                  </div>
                }
                <!-- aria-disabled (not disabled) keeps the button focusable after it is pressed. -->
                <button type="button" class="cta btn-solid" [attr.aria-disabled]="!canAddMore()" (click)="addToCart(p)">
                  {{ canAddMore() ? 'Add to cart' : 'All ' + inCartCount() + ' in your cart' }}
                </button>
                @if (inCartCount() > 0) {
                  <a class="cta btn-ghost view-cart" routerLink="/cart">View cart ({{ inCartCount() }})</a>
                }
              }

              <!-- Announces the result of pressing Add to cart. -->
              <p class="fine" role="status">{{ notice() }}</p>
            </section>
          </article>
        } @else {
          <p class="state wrap" role="status">Loading…</p>
        }
      </main>
    }
  `,
  styles: `
    .back { padding-top: 28px; padding-bottom: 8px; }
    .details {
      display: grid;
      grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
      gap: clamp(28px, 5vw, 72px);
      align-items: start;
      padding-top: 20px;
      padding-bottom: 90px;
    }
    .main {
      display: block;
      width: 100%;
      height: auto;
      aspect-ratio: 4 / 5;
      object-fit: cover;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: var(--panel);
    }
    .thumbs { display: flex; flex-wrap: wrap; gap: 10px; margin: 12px 0 0; padding: 0; list-style: none; }
    .thumbs button {
      padding: 0;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: none;
      cursor: pointer;
      opacity: 0.55;
      transition: opacity 0.2s ease, border-color 0.2s ease;
    }
    .thumbs button:hover,
    .thumbs button[aria-pressed='true'] { opacity: 1; border-color: #fff; }
    .thumbs img { display: block; object-fit: cover; }
    .info { position: sticky; top: calc(var(--header) + 24px); }
    .kicker a { text-decoration: none; }
    .kicker a:hover { color: #fff; text-decoration: underline; }
    h1 {
      margin: 0;
      font-family: var(--display);
      font-size: clamp(2.4rem, 5vw, 3.6rem);
      font-weight: 400;
      line-height: 1;
      letter-spacing: 0.01em;
      text-transform: uppercase;
    }
    .price { margin: 14px 0 22px; font-family: var(--mono); font-size: 1.3rem; color: var(--accent); }
    .label {
      margin: 0 0 10px;
      font-family: var(--mono);
      font-size: 0.66rem;
      font-weight: 400;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .sizes { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 30px; padding: 0; list-style: none; }
    .sizes li {
      min-width: 46px;
      padding: 9px 14px;
      border: 1px solid #fff;
      border-radius: 999px;
      text-align: center;
      font-size: 0.78rem;
    }
    .description { margin: 0 0 32px; white-space: pre-line; line-height: 1.75; color: var(--text); }
    .stock {
      margin: 0 0 22px;
      font-family: var(--mono);
      font-size: 0.7rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }
    .stock.out { color: var(--danger); }
    .stock.few { color: var(--accent); }
    .buy-row { display: flex; align-items: center; gap: 14px; margin-bottom: 18px; }
    .fine.left { margin: 0; text-align: left; }
    .cta { width: 100%; padding: 16px; }
    .view-cart { margin-top: 10px; }
    .fine {
      min-height: 1em;
      margin: 12px 0 0;
      text-align: center;
      font-family: var(--mono);
      font-size: 0.64rem;
      letter-spacing: 0.08em;
      color: var(--muted);
    }
    .state { padding-top: 80px; padding-bottom: 80px; text-align: center; color: var(--muted); }
    @media (max-width: 820px) {
      .details { grid-template-columns: 1fr; }
      .info { position: static; }
    }
  `,
})
export class ProductDetailsPage {
  private readonly shop = inject(ProductService);
  private readonly cart = inject(CartService);

  /** Filled from the :id in /product/:id. */
  readonly id = input<string>();

  protected readonly currencyCode = CURRENCY_CODE;
  protected readonly lowStock = LOW_STOCK;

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

  /** How many pieces to add. */
  protected readonly quantity = signal(1);

  /** Pieces of this item already in the cart. */
  protected readonly inCartCount = computed(() => {
    const p = this.product();
    return p ? this.cart.quantityOf(p._id) : 0;
  });

  /** How many more can be added: the stock, less what is already in the cart. */
  protected readonly roomLeft = computed(() => {
    const p = this.product();
    return p ? Math.max(0, Math.min(p.stock, MAX_PER_ORDER) - this.inCartCount()) : 0;
  });

  protected readonly canAddMore = computed(() => this.roomLeft() > 0);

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
    if (!this.canAddMore()) return; // everything in stock is already in the cart
    const adding = Math.min(this.quantity(), this.roomLeft());
    this.cart.add(product._id, adding, Math.min(product.stock, MAX_PER_ORDER));
    this.notice.set(`Added ${adding} × ${product.name} to your cart.`);
    this.quantity.set(1);
  }

  protected async load(id: string | undefined): Promise<void> {
    this.product.set(null);
    this.notFound.set(false);
    this.error.set(null);
    this.selected.set(0);
    this.quantity.set(1);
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
