import { CurrencyPipe, NgOptimizedImage } from '@angular/common';
import { afterNextRender, Component, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { OrderDetailsPanel } from '../checkout/order-details-panel';
import { UnavailableItem } from '../checkout/order.model';
import { cloudinaryUrl } from '../shop-window/cloudinary-image';
import { CURRENCY_CODE } from '../shop-window/currency';
import { QuantityPicker } from '../shop-window/quantity-picker';
import { CartLine, CartService } from './cart.service';

@Component({
  selector: 'app-cart-page',
  imports: [CurrencyPipe, NgOptimizedImage, RouterLink, OrderDetailsPanel, QuantityPicker],
  template: `
    <main class="wrap cart">
      <p class="kicker">Your bag</p>
      <h1 #pageHeading tabindex="-1" class="page-title">Cart</h1>

      <!-- Announces what happened after an item is removed. -->
      <p class="notice" role="status">{{ notice() }}</p>

      <!-- Shown when someone else bought an item while this customer was checking out. -->
      @if (takenMessage()) {
        <p class="banner flag" role="alert">{{ takenMessage() }}</p>
      }

      @if (cart.error()) {
        <div class="state" role="alert">
          <p>{{ cart.error() }}</p>
          <button type="button" class="btn-ghost" (click)="cart.refresh()">Retry</button>
        </div>
      } @else if (cart.loading() && cart.lines().length === 0) {
        <p class="state" role="status">Loading your cart…</p>
      } @else if (cart.count() === 0) {
        <div class="state">
          <p>Your cart is empty.</p>
          <a class="btn-solid" routerLink="/" fragment="shop">Go to the shop</a>
        </div>
      } @else {
        <div class="layout">
          <ul class="lines">
            @for (line of cart.lines(); track line.id) {
              <li [class.unavailable]="line.problem === 'gone' || line.problem === 'sold_out'">
                @if (line.product; as product) {
                  <img [ngSrc]="thumbnail(product.images[0])" width="72" height="90" alt="" />
                  <div class="info">
                    <a class="name" [routerLink]="['/product', product._id]">{{ product.name }}</a>
                    <span class="meta">
                      Size {{ product.size }} · {{ product.price | currency: currencyCode : 'symbol-narrow' }} each
                    </span>
                    @if (line.problem === 'sold_out') {
                      <span class="flag meta">Sold out. Remove it to continue.</span>
                    } @else {
                      <div class="qty-row">
                        <app-quantity-picker
                          [value]="line.quantity"
                          [max]="line.problem === 'too_many' ? line.quantity : line.maxQuantity"
                          [label]="product.name"
                          (changed)="cart.setQuantity(line.id, $event)"
                        />
                        @if (line.problem === 'too_many') {
                          <span class="flag small">Only {{ line.maxQuantity }} left.</span>
                          <button type="button" class="fix" (click)="cart.setQuantity(line.id, line.maxQuantity)">
                            Change to {{ line.maxQuantity }}
                          </button>
                        }
                      </div>
                    }
                  </div>
                  @if (!line.problem) {
                    <span class="price">{{ product.price * line.quantity | currency: currencyCode : 'symbol-narrow' }}</span>
                  }
                } @else {
                  <div class="thumb-blank" aria-hidden="true"></div>
                  <div class="info">
                    <span class="flag">This item is no longer available.</span>
                  </div>
                }

                <button type="button" class="remove" [attr.aria-label]="removeLabel(line)" (click)="remove(line)">
                  Remove
                </button>
              </li>
            }
          </ul>

          <aside class="summary" aria-label="Order summary">
            <p class="kicker">Summary</p>
            <p class="total">
              <span>Total</span>
              <span>{{ cart.total() | currency: currencyCode : 'symbol-narrow' }}</span>
            </p>

            @if (cart.hasProblems()) {
              <p class="flag small" role="alert">Some items are not available in that quantity. Fix them to continue.</p>
            }

            <button
              type="button"
              class="btn-solid wide"
              [disabled]="!cart.canCheckout()"
              (click)="checkoutOpen.set(true)"
            >
              Proceed to checkout
            </button>
            <a class="text-link continue" routerLink="/" fragment="shop">Continue shopping</a>
          </aside>
        </div>
      }

      @if (checkoutOpen()) {
        <app-order-details-panel (closed)="checkoutOpen.set(false)" (itemsTaken)="onItemsTaken($event)" />
      }
    </main>
  `,
  styles: `
    .cart { padding-top: 48px; padding-bottom: 100px; }
    .notice:empty { display: none; }
    .notice, .banner { margin: 0 0 18px; font-size: 0.9rem; color: var(--text); }
    .banner {
      padding: 12px 16px;
      border: 1px solid rgba(255, 107, 107, 0.35);
      border-radius: 12px;
      background: rgba(255, 107, 107, 0.12);
    }
    .state { padding: 60px 0; text-align: center; color: var(--muted); }
    .state p { margin: 0 0 18px; }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 320px;
      gap: clamp(24px, 4vw, 56px);
      align-items: start;
    }
    .lines { margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--line); }
    .lines li {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 18px 0;
      border-bottom: 1px solid var(--line);
    }
    .lines img, .thumb-blank {
      flex: none;
      width: 72px;
      height: 90px;
      border: 1px solid var(--line);
      border-radius: 10px;
      object-fit: cover;
      background: var(--panel);
    }
    .info { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 0; }
    .name { font-weight: 500; text-decoration: none; }
    .name:hover { text-decoration: underline; text-underline-offset: 4px; }
    .meta {
      font-family: var(--mono);
      font-size: 0.66rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .unavailable img { opacity: 0.4; }
    .price { font-family: var(--mono); color: var(--accent); }
    .qty-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 6px; }
    .fix {
      padding: 6px 12px;
      border: 1px solid var(--accent);
      border-radius: 999px;
      background: none;
      color: var(--accent);
      font-size: 0.75rem;
      cursor: pointer;
    }
    .remove {
      padding: 7px 14px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: none;
      color: var(--muted);
      font-family: var(--mono);
      font-size: 0.62rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      cursor: pointer;
    }
    .remove:hover { border-color: var(--danger); color: var(--danger); }
    .summary {
      position: sticky;
      top: calc(var(--header) + 24px);
      padding: 22px 24px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--panel);
    }
    .total {
      display: flex;
      justify-content: space-between;
      margin: 0 0 20px;
      font-family: var(--display);
      font-size: 1.6rem;
      text-transform: uppercase;
    }
    .small { font-size: 0.85rem; }
    .wide { width: 100%; padding: 15px; }
    .continue { display: block; margin-top: 16px; text-align: center; }
    @media (max-width: 820px) {
      .layout { grid-template-columns: 1fr; }
      .summary { position: static; }
    }
    @media (max-width: 480px) {
      .lines li { flex-wrap: wrap; }
      .price { margin-left: 88px; }
    }
  `,
})
export class CartPage {
  private readonly injector = inject(Injector);
  protected readonly cart = inject(CartService);

  protected readonly currencyCode = CURRENCY_CODE;
  protected readonly notice = signal('');
  protected readonly takenMessage = signal('');
  protected readonly checkoutOpen = signal(false);

  private readonly heading = viewChild<ElementRef<HTMLElement>>('pageHeading');

  constructor() {
    // Reads the latest price and availability of every item in the cart.
    void this.cart.refresh();
  }

  protected thumbnail(url: string): string {
    return cloudinaryUrl(url, 120);
  }

  protected removeLabel(line: CartLine): string {
    return line.product ? `Remove ${line.product.name} from cart` : 'Remove unavailable item from cart';
  }

  protected remove(line: CartLine): void {
    this.cart.remove(line.id);
    this.notice.set(`${line.product?.name ?? 'The item'} was removed from your cart.`);
    // The Remove button no longer exists, so put focus on the page heading instead of losing it.
    afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
  }

  /**
   * Someone else bought some pieces first. Items with none left are removed, the others are
   * lowered to what is left, and the buyer is told. Nothing else in the cart changes.
   */
  protected onItemsTaken(items: UnavailableItem[]): void {
    const notes: string[] = [];
    for (const item of items) {
      const name = item.name ?? 'An item';
      if (item.available <= 0) {
        this.cart.remove(item.id);
        notes.push(`${name} sold out and was removed`);
      } else {
        this.cart.setQuantity(item.id, item.available);
        notes.push(`${name}: only ${item.available} left, so your cart now has ${item.available}`);
      }
    }
    this.takenMessage.set(`Someone just bought some of these. ${notes.join('. ')}. Check your cart and try again.`);
    void this.cart.refresh();
  }
}
