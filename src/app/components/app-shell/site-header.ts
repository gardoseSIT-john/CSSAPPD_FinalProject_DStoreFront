import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CartService } from '../cart/cart.service';
import { BRAND } from './brand.config';

@Component({
  selector: 'app-site-header',
  imports: [RouterLink],
  templateUrl: './site-header.html',
  styleUrl: './site-header.css',
})
export class SiteHeader {
  protected readonly brand = BRAND;
  protected readonly cart = inject(CartService);

  protected readonly cartLabel = computed(() => {
    const count = this.cart.count();
    if (count === 0) return ', empty';
    return `, ${count} ${count === 1 ? 'item' : 'items'}`;
  });
}
