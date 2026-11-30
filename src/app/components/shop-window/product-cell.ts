import { CurrencyPipe, NgOptimizedImage } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { cloudinaryUrl } from './cloudinary-image';
import { CURRENCY_CODE } from './currency';
import { Product } from './product.model';

@Component({
  selector: 'app-product-cell',
  imports: [NgOptimizedImage, RouterLink, CurrencyPipe],
  template: `
    <div class="card">
      <a
        class="cell"
        [class.dimmed]="admin() && !product().isActive"
        [routerLink]="['/product', product()._id]"
      >
        <div class="media">
          <!-- The name is already in the link text, so the picture itself is decorative. -->
          <img [ngSrc]="imageUrl()" width="400" height="533" alt="" />
        </div>

        <!-- DOM order = reading order: name, size, price. Position on screen is set in CSS. -->
        <span class="name">{{ product().name }}</span>
        <span class="size"><span class="sr-only">Size </span>{{ product().size }}</span>
        <span class="price">{{ product().price | currency: currencyCode : 'symbol-narrow' }}</span>

        @if (admin() && badge()) {
          <span class="badge"><span class="sr-only">Status: </span>{{ badge() }}</span>
        }
      </a>

      <!-- Buttons can't sit inside the link, so the admin controls are a separate row. -->
      @if (admin()) {
        <div class="admin-bar">
          <button type="button" [attr.aria-label]="'Edit ' + product().name" (click)="edit.emit(product())">
            Edit
          </button>
          <button
            type="button"
            [attr.aria-label]="(product().isActive ? 'Hide ' : 'Unhide ') + product().name"
            (click)="toggleActive.emit(product())"
          >
            {{ product().isActive ? 'Hide' : 'Unhide' }}
          </button>
          <button type="button" [attr.aria-label]="'Remove ' + product().name" (click)="remove.emit(product())">
            Remove
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }

    .cell {
      position: relative;
      display: block;
      overflow: hidden;
      border-radius: 6px;
      color: #fff;
      text-decoration: none;
      transition: transform 0.15s ease;
    }
    .media {
      position: relative;
      aspect-ratio: 3 / 4;
      background: #e5e5e5;
    }
    .media img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .dimmed .media { opacity: 0.45; }

    /* Dark backgrounds behind all text keep the contrast readable on any photo. */
    .size, .badge {
      position: absolute;
      top: 0.5rem;
      padding: 0.15rem 0.5rem;
      border-radius: 4px;
      background: rgba(0, 0, 0, 0.8);
      font-size: 0.875rem;
    }
    .size { right: 0.5rem; }
    .badge { left: 0.5rem; }

    .price, .name {
      position: absolute;
      bottom: 0;
      padding: 1.5rem 0.5rem 0.5rem;
      background: linear-gradient(to top, rgba(0, 0, 0, 0.85), rgba(0, 0, 0, 0));
      font-size: 0.9rem;
    }
    .price { left: 0; font-weight: 600; }
    .name {
      right: 0;
      left: 4.5rem;
      text-align: right;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .admin-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.5rem;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }

    /* Mouse users: the name appears and the cell grows on hover or keyboard focus.
       Touch screens have no hover, so they keep the name visible and never grow. */
    @media (hover: hover) {
      .name { opacity: 0; transition: opacity 0.15s ease; }
      .cell:hover, .cell:focus-visible { transform: scale(1.05); z-index: 1; }
      .cell:hover .name, .cell:focus-visible .name { opacity: 1; }
    }
  `,
})
export class ProductCell {
  readonly product = input.required<Product>();

  /** True for a logged-in admin: shows status badges and the Edit, Hide and Remove buttons. */
  readonly admin = input(false);

  readonly edit = output<Product>();
  readonly toggleActive = output<Product>();
  readonly remove = output<Product>();

  protected readonly currencyCode = CURRENCY_CODE;

  /** A small Cloudinary copy of the first picture. */
  protected readonly imageUrl = computed(() => cloudinaryUrl(this.product().images[0], 400));

  /** For admins: 'Hidden', 'Reserved', 'Sold', or a mix. Empty for a normal, visible item. */
  protected readonly badge = computed(() => {
    const p = this.product();
    const labels: string[] = [];
    if (!p.isActive) labels.push('Hidden');
    if (p.status !== 'available') labels.push(p.status === 'reserved' ? 'Reserved' : 'Sold');
    return labels.join(' · ');
  });
}
