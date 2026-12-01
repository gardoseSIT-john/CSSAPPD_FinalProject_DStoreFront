import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { OrderStatus } from '../checkout/order.model';

/** Every number on the Dashboard and Finance pages. FINANCE.md explains each one. */
export interface ShopStats {
  generatedAt: string;
  timeZone: string;
  lowStockLimit: number;
  money: {
    collected: number;
    refunded: number;
    refundsOwed: number;
    netSales: number;
    awaitingPayment: number;
    averageOrder: number;
    paidOrders: number;
    itemsSold: number;
    bestSeller: { name: string; pieces: number } | null;
  };
  today: { collected: number; orders: number };
  chart: { day: string; collected: number; refunded: number; net: number }[];
  transactions: {
    at: string;
    kind: 'payment' | 'refund' | 'refund_due';
    reference: string;
    method: 'qr' | 'cash';
    amount: number;
    orderId: string;
  }[];
  orders: { total: number; byStatus: Record<OrderStatus, number>; stale: number; cancelRate: number };
  stock: { products: number; hidden: number; outOfStock: number; lowStock: number; units: number; value: number };
}

@Injectable({ providedIn: 'root' })
export class StatsService {
  private readonly http = inject(HttpClient);

  readonly stats = signal<ShopStats | null>(null);
  readonly error = signal<string | null>(null);

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.stats.set(await firstValueFrom(this.http.get<ShopStats>(`${environment.apiUrl}/admin/stats`)));
    } catch {
      this.error.set('Could not load your shop numbers. Check your connection and refresh.');
    }
  }
}

/** "2026-12-10" -> a short label like "Thu" or "Dec 10" (the date itself is already in the shop's time zone). */
export function dayLabel(day: string, style: 'weekday' | 'date'): string {
  const date = new Date(`${day}T12:00:00Z`);
  return style === 'weekday'
    ? date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
