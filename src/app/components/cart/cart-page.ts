import { CurrencyPipe, NgOptimizedImage } from '@angular/common';
import { afterNextRender, Component, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { OrderDetailsPanel } from '../checkout/order-details-panel';
import { UnavailableItem } from '../checkout/order.model';
import { cloudinaryUrl } from '../shop-window/cloudinary-image';
import { CURRENCY_CODE } from '../shop-window/currency';
import { CartLine, CartService } from './cart.service';

@Component({
  selector: 'app-cart-page',
  imports: [CurrencyPipe, NgOptimizedImage, RouterLink, OrderDetailsPanel],
  template: `
    <main>
      <h1 #pageHeading tabindex="-1">Cart</h1>

      <!-- Announces what happened after an item is removed. -->
      <p role="status">{{ notice() }}</p>

      <!-- Shown when someone else bought an item while this customer was checking out. -->
      @if (takenMessage()) {
        <p class="flag" role="alert">{{ takenMessage() }}</p>
      }

      @if (cart.error()) {
        <p role="alert">{{ cart.error() }}</p>
        <button type="button" (click)="cart.refresh()">Retry</button>
      } @else if (cart.loading() && cart.lines().length === 0) {
        <p role="status">Loading your cart…</p>
      } @else if (cart.count() === 0) {
        <p>Your cart is empty.</p>
        <a routerLink="/">Go to the shop</a>
      } @else {
        <ul class="lines">
          @for (line of cart.lines(); track line.id) {
            <li [class.unavailable]="!line.available">
              @if (line.product; as product) {
                <img [ngSrc]="thumbnail(product.images[0])" width="60" height="80" alt="" />
                <div class="info">
                  <a [routerLink]="['/product', product._id]">{{ product.name }}</a>
                  <span>Size {{ product.size }}</span>
                  @if (line.available) {
                    <span class="price">{{ product.price | currency: currencyCode : 'symbol-narrow' }}</span>
                  } @else {
                    <span class="flag">No longer available</span>
                  }
                </div>
              } @else {
                <div class="info">
                  <span class="flag">This item is no longer available.</span>
                </div>
              }

              <button type="button" [attr.aria-label]="removeLabel(line)" (click)="remove(line)">Remove</button>
            </li>
          }
        </ul>

        <p class="total">Total: {{ cart.total() | currency: currencyCode : 'symbol-narrow' }}</p>

        @if (cart.hasUnavailable()) {
          <p class="flag" role="alert">Some items are no longer available. Remove them to continue.</p>
        }

        <button type="button" [disabled]="!cart.canCheckout()" (click)="checkoutOpen.set(true)">
          Proceed to checkout
        </button>

        <p><a routerLink="/">Continue shopping</a></p>
      }

      @if (checkoutOpen()) {
        <app-order-details-panel (closed)="checkoutOpen.set(false)" (itemsTaken)="onItemsTaken($event)" />
      }
    </main>
  `,
  styles: `
    .lines { margin: 1rem 0; padding: 0; list-style: none; }
    .lines li {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 0.75rem 0;
      border-bottom: 1px solid #d0d0d0;
    }
    .lines img { object-fit: cover; }
    .info { display: flex; flex-direction: column; gap: 0.15rem; flex: 1; }
    .price { font-weight: 600; }
    .unavailable .info { opacity: 0.75; }
    .flag { color: #b00020; font-weight: 600; }
    .total { font-size: 1.25rem; font-weight: 600; }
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

  /** Someone else got these items first: remove them from the cart and explain. The other items stay. */
  protected onItemsTaken(items: UnavailableItem[]): void {
    for (const item of items) {
      this.cart.remove(item.id);
    }
    const names = items.map((item) => item.name ?? 'An item').join(', ');
    this.takenMessage.set(
      items.length === 1
        ? `This item was just taken: ${names}. It was removed from your cart.`
        : `These items were just taken: ${names}. They were removed from your cart.`,
    );
  }
}
