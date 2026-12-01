import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../admin-access/auth.service';
import { CURRENCY_CODE } from '../shop-window/currency';
import { dayLabel, StatsService } from './stats.service';

@Component({
  selector: 'app-admin-dashboard',
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.css',
})
export class AdminDashboard {
  protected readonly service = inject(StatsService);
  protected readonly username = inject(AuthService).username;
  protected readonly greeting = greetingFor(new Date().getHours());
  protected readonly currencyCode = CURRENCY_CODE;

  protected readonly s = this.service.stats;
  protected readonly loading = computed(() => this.s() === null && !this.service.error());

  /** The jobs waiting for the admin. Each tile opens that tab of Orders. */
  protected readonly tasks = computed(() => {
    const n = this.s()?.orders.byStatus;
    return [
      { label: 'Payments to check', tab: 'payment_review', value: n?.payment_review ?? 0 },
      { label: 'To ship', tab: 'to_ship', value: n?.to_ship ?? 0 },
      { label: 'Meet-ups to confirm', tab: 'pending', value: n?.pending ?? 0 },
      { label: 'Unpaid orders', tab: 'awaiting_payment', value: n?.awaiting_payment ?? 0 },
      { label: 'Needs attention', tab: 'attention', value: this.s()?.orders.stale ?? 0 },
    ];
  });

  protected readonly productRows = computed(() => {
    const st = this.s()?.stock;
    const limit = this.s()?.lowStockLimit ?? 3;
    return [
      { label: 'Out of stock', tab: 'soldout', value: st?.outOfStock ?? 0, urgent: true },
      { label: `Low stock (${limit} or less)`, tab: 'low', value: st?.lowStock ?? 0, urgent: false },
      { label: 'Hidden from store', tab: 'hidden', value: st?.hidden ?? 0, urgent: false },
      { label: 'All products', tab: null, value: st?.products ?? 0, urgent: false },
    ];
  });

  protected readonly orderRows = computed(() => {
    const s = this.s();
    return [
      { label: 'Placed today', tab: null, value: s?.today.orders ?? 0 },
      { label: 'Shipped', tab: 'shipped', value: s?.orders.byStatus.shipped ?? 0 },
      { label: 'Completed', tab: 'completed', value: s?.orders.byStatus.completed ?? 0 },
      { label: 'Cancelled', tab: 'cancelled', value: s?.orders.byStatus.cancelled ?? 0 },
      { label: 'All orders', tab: null, value: s?.orders.total ?? 0 },
    ];
  });

  /** Money collected on each of the last 7 days. */
  protected readonly week = computed(() => {
    const days = (this.s()?.chart ?? []).slice(-7);
    const max = Math.max(...days.map((d) => d.collected), 1);
    return days.map((d, i) => ({
      label: i === days.length - 1 ? 'Today' : dayLabel(d.day, 'weekday'),
      value: d.collected,
      height: Math.round((d.collected / max) * 100),
    }));
  });

  protected readonly checks = computed(() => {
    const s = this.s();
    if (!s) return [];
    return [
      { label: 'Check every payment screenshot', done: s.orders.byStatus.payment_review === 0 },
      { label: 'Ship every paid order', done: s.orders.byStatus.to_ship === 0 },
      { label: 'No orders waiting too long', done: s.orders.stale === 0 },
      { label: 'No refunds owed', done: s.money.refundsOwed === 0 },
      { label: 'Nothing on sale is out of stock', done: s.stock.outOfStock === 0 },
    ];
  });

  protected readonly checksDone = computed(() => this.checks().filter((c) => c.done).length);

  constructor() {
    void this.service.load();
  }
}

function greetingFor(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
