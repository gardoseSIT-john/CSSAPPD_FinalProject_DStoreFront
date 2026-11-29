import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { NewProduct, Product } from './product.model';

@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/products`;

  /** Items for sale, newest first. */
  readonly products = signal<Product[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.products.set(await firstValueFrom(this.http.get<Product[]>(this.url)));
      this.loaded.set(true);
    } catch {
      this.error.set('Could not load the shop. Check your connection and try again.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Saves a new product (admin only), then reloads the list. Errors are passed on to the caller. */
  async add(product: NewProduct): Promise<Product> {
    const created = await firstValueFrom(this.http.post<Product>(this.url, product));
    await this.load();
    return created;
  }
}
