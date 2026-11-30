import { Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { OrderService } from '../order.service';
import { Order, OrderStatus, orderTotal, sameDay } from '../order.model';

const DAYS = 14;

// how each kind of order shows up in the money list
const KIND: Partial<Record<OrderStatus, { label: string; tone: string; sign: string }>> = {
  delivered: { label: 'Sale', tone: 'is-green', sign: '+' },
  to_ship: { label: 'Pending', tone: 'is-blue', sign: '' },
  shipping: { label: 'Pending', tone: 'is-blue', sign: '' },
  returned: { label: 'Refunded', tone: 'is-red', sign: '−' },
};

/** My Balance: money from delivered orders, money on the way, refunds, and sales per day. */
@Component({
  selector: 'app-admin-finance',
  imports: [RouterLink, CurrencyPipe, DatePipe],
  templateUrl: './admin-finance.html',
  styleUrl: './admin-finance.css',
})
export class AdminFinance {
  protected readonly days = DAYS;
  protected readonly kind = KIND;
  protected readonly total = orderTotal;

  protected readonly failed = signal(false);
  private readonly data = toSignal(
    inject(OrderService)
      .getAll()
      .pipe(
        catchError(() => {
          this.failed.set(true);
          return of([] as Order[]);
        }),
      ),
  );

  protected readonly loading = computed(() => this.data() === undefined);
  private readonly orders = computed(() => this.data() ?? []);

  private sum(statuses: OrderStatus[]) {
    return this.orders()
      .filter((o) => statuses.includes(o.status))
      .reduce((s, o) => s + orderTotal(o), 0);
  }

  protected readonly money = computed(() => {
    const delivered = this.orders().filter((o) => o.status === 'delivered');
    const balance = this.sum(['delivered']);

    // best seller = most pieces delivered
    const pieces = new Map<string, number>();
    for (const o of delivered) {
      const name = o.product?.name ?? 'Deleted product';
      pieces.set(name, (pieces.get(name) ?? 0) + (o.quantity ?? 1));
    }
    const best = [...pieces.entries()].sort((a, b) => b[1] - a[1])[0];

    return {
      balance,
      pending: this.sum(['to_ship', 'shipping']),
      unpaid: this.sum(['unpaid']),
      refunded: this.sum(['returned']),
      deliveredCount: delivered.length,
      average: delivered.length ? balance / delivered.length : 0,
      best: best ? `${best[0]} (${best[1]} sold)` : '—',
    };
  });

  /** delivered sales for each of the last DAYS days */
  protected readonly chart = computed(() => {
    const delivered = this.orders().filter((o) => o.status === 'delivered');
    const days = Array.from({ length: DAYS }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (DAYS - 1 - i));
      return d;
    });
    const values = days.map((d) =>
      delivered.filter((o) => sameDay(new Date(o.createdAt), d)).reduce((s, o) => s + orderTotal(o), 0),
    );
    const max = Math.max(...values, 1);
    return days.map((d, i) => ({
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      value: values[i],
      height: Math.round((values[i] / max) * 100),
    }));
  });

  protected readonly transactions = computed(() => this.orders().filter((o) => KIND[o.status]));
}
