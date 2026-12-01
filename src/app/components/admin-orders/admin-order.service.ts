import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AdminOrder, OrderStatus } from './admin-order.model';

@Injectable({ providedIn: 'root' })
export class AdminOrderService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/orders`;

  // Lets a slow, older request be ignored when a newer one has been started.
  private latestLoad = 0;

  /** Every order, newest first. */
  readonly orders = signal<AdminOrder[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);
  readonly lastUpdated = signal<Date | null>(null);

  async load(): Promise<void> {
    const requestId = ++this.latestLoad;
    if (!this.loaded()) this.loading.set(true);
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
      if (requestId === this.latestLoad) this.loading.set(false);
    }
  }

  /** Moves an order one step. Errors are passed on to the caller. */
  async setStatus(id: string, status: OrderStatus, note = ''): Promise<AdminOrder> {
    const updated = await firstValueFrom(this.http.patch<AdminOrder>(`${this.url}/${id}/status`, { status, note }));
    this.replace(updated);
    return updated;
  }

  /** Records that a refund was sent. */
  async recordRefund(id: string, refund: { amount: number; reference: string; note: string }): Promise<AdminOrder> {
    const updated = await firstValueFrom(this.http.patch<AdminOrder>(`${this.url}/${id}/refund`, refund));
    this.replace(updated);
    return updated;
  }

  /** The buyer's payment screenshot, as a picture only this page can show. */
  async proof(id: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.url}/${id}/proof`, { responseType: 'blob' }));
  }

  private replace(updated: AdminOrder): void {
    this.orders.update((list) => list.map((o) => (o._id === updated._id ? updated : o)));
  }
}
