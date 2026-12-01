import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Product } from './product.model';

/** The products customers see. (The admin pages use AdminProductService.) */
@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/products`;

  // Lets a slow, older request be ignored when a newer one has been started.
  private latestLoad = 0;

  /** Every product on show, sold-out ones included (stock 0). */
  readonly products = signal<Product[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);

  async load(): Promise<void> {
    const requestId = ++this.latestLoad;
    this.loading.set(true);
    this.error.set(null);

    try {
      const list = await firstValueFrom(this.http.get<Product[]>(this.url));
      if (requestId !== this.latestLoad) return;
      this.products.set(list);
      this.loaded.set(true);
    } catch {
      if (requestId === this.latestLoad) {
        this.error.set('Could not load the shop. Check your connection and try again.');
      }
    } finally {
      if (requestId === this.latestLoad) {
        this.loading.set(false);
      }
    }
  }

  /**
   * Fetches one product for its details page.
   * Throws an HttpErrorResponse with status 404 when it is unknown, hidden or removed.
   */
  getOne(id: string): Promise<Product> {
    return firstValueFrom(this.http.get<Product>(`${this.url}/${encodeURIComponent(id)}`));
  }
}
