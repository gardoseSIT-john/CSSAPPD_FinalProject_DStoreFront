import { CurrencyPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { cloudinaryUrl } from './cloudinary-image';
import { CURRENCY_CODE } from './currency';
import { LOW_STOCK, Product } from './product.model';

@Component({
  selector: 'app-product-cell',
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './product-cell.html',
  styleUrl: './product-cell.css',
})
export class ProductCell {
  readonly product = input.required<Product>();

  protected readonly currencyCode = CURRENCY_CODE;
  protected readonly lowStock = LOW_STOCK;

  /** A small Cloudinary copy of the first picture. */
  protected readonly imageUrl = computed(() => cloudinaryUrl(this.product().images[0], 600));

  /** The second picture, shown on hover. Null when there is only one. */
  protected readonly altImageUrl = computed(() => {
    const second = this.product().images[1];
    return second ? cloudinaryUrl(second, 600) : null;
  });
}
