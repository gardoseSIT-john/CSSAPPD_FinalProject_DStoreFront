import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { NewProduct, Product } from '../shop-window/product.model';

/** The admin's products: hidden and sold-out ones included, removed ones left out. */
@Injectable({ providedIn: 'root' })
export class AdminProductService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/products`;
  private readonly listUrl = `${environment.apiUrl}/admin/products`;

  private latestLoad = 0;

  readonly products = signal<Product[]>([]);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);

  async load(): Promise<void> {
    const requestId = ++this.latestLoad;
    this.error.set(null);
    try {
      const list = await firstValueFrom(this.http.get<Product[]>(this.listUrl));
      if (requestId !== this.latestLoad) return;
      this.products.set(list);
      this.loaded.set(true);
    } catch {
      if (requestId === this.latestLoad) {
        this.error.set('Could not load the products. Check your connection and try again.');
      }
    }
  }

  // Each change below puts the server's answer straight into the list.
  // Errors are passed on to the caller (400 = invalid, 404 = gone, 409 = stock changed meanwhile).

  async add(product: NewProduct): Promise<Product> {
    const created = await firstValueFrom(this.http.post<Product>(this.url, product));
    this.products.update((list) => [created, ...list]);
    return created;
  }

  /** Saves the form. expectedStock is the stock the form showed when it opened. */
  async update(id: string, product: NewProduct, expectedStock: number): Promise<Product> {
    const updated = await firstValueFrom(
      this.http.patch<Product>(`${this.url}/${id}`, { ...product, expectedStock }),
    );
    this.replace(updated);
    return updated;
  }

  /** The quick stock edit in the table. */
  async setStock(product: Product, stock: number): Promise<Product> {
    const updated = await firstValueFrom(
      this.http.patch<Product>(`${this.url}/${product._id}/stock`, { stock, expectedStock: product.stock }),
    );
    this.replace(updated);
    return updated;
  }

  /** Hides (false) or shows (true) a product in the store. */
  async setActive(product: Product, isActive: boolean): Promise<Product> {
    const updated = await firstValueFrom(
      this.http.patch<Product>(`${this.url}/${product._id}/visibility`, { isActive }),
    );
    this.replace(updated);
    return updated;
  }

  /** Removes a product from the shop (the record is kept, marked as removed). */
  async remove(product: Product): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.url}/${product._id}`));
    this.products.update((list) => list.filter((p) => p._id !== product._id));
  }

  /** Puts one product's fresh copy in the list. */
  replace(updated: Product): void {
    this.products.update((list) => list.map((p) => (p._id === updated._id ? updated : p)));
  }
}
