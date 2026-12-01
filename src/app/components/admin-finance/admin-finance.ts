import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { dayLabel, StatsService } from '../admin-dashboard/stats.service';
import { CURRENCY_CODE } from '../shop-window/currency';

const KIND = {
  payment: { label: 'Payment', tone: 'is-green' },
  refund: { label: 'Refund sent', tone: 'is-red' },
  refund_due: { label: 'Refund due', tone: 'is-orange' },
} as const;

/** My Balance: every money number from the server (see FINANCE.md), the daily chart and the transactions. */
@Component({
  selector: 'app-admin-finance',
  imports: [RouterLink, CurrencyPipe, DatePipe],
  templateUrl: './admin-finance.html',
  styleUrl: './admin-finance.css',
})
export class AdminFinance {
  protected readonly service = inject(StatsService);
  protected readonly s = this.service.stats;
  protected readonly kind = KIND;
  protected readonly currencyCode = CURRENCY_CODE;

  protected readonly loading = computed(() => this.s() === null && !this.service.error());

  protected readonly chart = computed(() => {
    const days = this.s()?.chart ?? [];
    const max = Math.max(...days.map((d) => d.collected), 1);
    return days.map((d) => ({
      label: dayLabel(d.day, 'date'),
      collected: d.collected,
      refunded: d.refunded,
      net: d.net,
      height: Math.round((d.collected / max) * 100),
    }));
  });

  constructor() {
    void this.service.load();
  }
}
