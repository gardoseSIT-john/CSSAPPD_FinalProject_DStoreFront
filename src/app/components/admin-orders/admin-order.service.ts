import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AdminOrder } from './admin-order.model';

@Injectable({ providedIn: 'root' })
export class AdminOrderService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/orders`;

  // Lets a slow, older request be ignored when a newer one has been started.
  private latestLoad = 0;

  /** Every order, newest first. The page groups them into tabs. */
  readonly orders = signal<AdminOrder[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);
  readonly lastUpdated = signal<Date | null>(null);

  async load(): Promise<void> {
    const requestId = ++this.latestLoad;
    // Only the very first load shows a loading state. Later refreshes keep the list in place.
    if (!this.loaded()) {
      this.loading.set(true);
    }
    this.error.set(null);

    try {
      const list = await firstValueFrom(this.http.get<AdminOrder[]>(this.url));
      if (requestId !== this.latestLoad) return;
      this.orders.set(list);
      this.loaded.set(true);
      this.lastUpdated.set(new Date());
    } catch {
      if (requestId === this.latestLoad) {
        this.error.set('Could not load the orders. Check your connection and try again.');
      }
    } finally {
      if (requestId === this.latestLoad) {
        this.loading.set(false);
      }
    }
  }

  /** Moves an order to a new status, then reloads the list. Errors are passed on to the caller. */
  async setStatus(id: string, status: 'confirmed' | 'completed' | 'cancelled'): Promise<void> {
    await firstValueFrom(this.http.patch<AdminOrder>(`${this.url}/${id}/status`, { status }));
    await this.load();
  }
}
