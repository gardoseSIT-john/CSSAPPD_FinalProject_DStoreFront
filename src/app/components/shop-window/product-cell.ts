import { CurrencyPipe, NgOptimizedImage } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CURRENCY_CODE } from './currency';
import { Product } from './product.model';

@Component({
  selector: 'app-product-cell',
  imports: [NgOptimizedImage, RouterLink, CurrencyPipe],
  template: `
    <a class="cell" [routerLink]="['/product', product()._id]">
      <div class="media">
        <!-- The name is already in the link text, so the picture itself is decorative. -->
        <img [ngSrc]="product().images[0]" fill sizes="(max-width: 600px) 50vw, 25vw" alt="" />
      </div>

      <!-- DOM order = reading order: name, size, price. Position on screen is set in CSS. -->
      <span class="name">{{ product().name }}</span>
      <span class="size"><span class="sr-only">Size </span>{{ product().size }}</span>
      <span class="price">{{ product().price | currency: currencyCode : 'symbol-narrow' }}</span>
    </a>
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
    .media img { object-fit: cover; }

    /* Dark backgrounds behind all text keep the contrast readable on any photo. */
    .size {
      position: absolute;
      top: 0.5rem;
      right: 0.5rem;
      padding: 0.15rem 0.5rem;
      border-radius: 4px;
      background: rgba(0, 0, 0, 0.8);
      font-size: 0.875rem;
    }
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
  protected readonly currencyCode = CURRENCY_CODE;
}
