import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from '../admin-access/auth.service';
import { NewProduct, Product } from './product.model';

@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private readonly url = `${environment.apiUrl}/products`;
  private readonly adminUrl = `${environment.apiUrl}/admin/products`;

  // Lets a slow, older request be ignored when a newer one has been started.
  private latestLoad = 0;

  /**
   * The items shown on the main page.
   * Logged out: items for sale. Logged in as admin: everything that isn't removed
   * (including hidden, reserved and sold items), so the admin can manage them.
   */
  readonly products = signal<Product[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);

  async load(): Promise<void> {
    const asAdmin = this.auth.hasValidToken();
    const requestId = ++this.latestLoad;
    this.loading.set(true);
    this.error.set(null);

    try {
      const list = await firstValueFrom(this.http.get<Product[]>(asAdmin ? this.adminUrl : this.url));
      if (requestId !== this.latestLoad) return;
      this.products.set(asAdmin ? list.filter((p) => p.removedAt === null) : list);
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
   * Reserved and sold items are returned, with their status.
   */
  getOne(id: string): Promise<Product> {
    return firstValueFrom(this.http.get<Product>(`${this.url}/${encodeURIComponent(id)}`));
  }

  // The four methods below are admin-only. Each reloads the list when it succeeds,
  // and passes errors on to the caller.

  async add(product: NewProduct): Promise<Product> {
    const created = await firstValueFrom(this.http.post<Product>(this.url, product));
    await this.load();
    return created;
  }

  async update(id: string, product: NewProduct): Promise<Product> {
    const updated = await firstValueFrom(this.http.patch<Product>(`${this.url}/${id}`, product));
    await this.load();
    return updated;
  }

  /** Hides (false) or unhides (true) an item. */
  async setActive(id: string, isActive: boolean): Promise<void> {
    await firstValueFrom(this.http.patch<Product>(`${this.url}/${id}/visibility`, { isActive }));
    await this.load();
  }

  /** Removes an item from the shop (the record is kept, marked as removed). */
  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<{ message: string }>(`${this.url}/${id}`));
    await this.load();
  }
}
