import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { STATUS_LABELS } from '../checkout/order.model';
import { cloudinaryUrl } from '../shop-window/cloudinary-image';
import { CURRENCY_CODE } from '../shop-window/currency';
import { actionsFor, AdminOrder, OrderAction, OrderStatus } from './admin-order.model';
import { AdminOrderService } from './admin-order.service';
import { ProofDialog, RefundDialog, StepDialog } from './order-dialogs';

type Tab = 'all' | 'attention' | 'refunds' | OrderStatus;

const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'attention', label: 'Needs attention' },
  { key: 'payment_review', label: 'Check payment' },
  { key: 'awaiting_payment', label: 'Unpaid' },
  { key: 'to_ship', label: 'To ship' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'pending', label: 'Meet-ups to confirm' },
  { key: 'confirmed', label: 'Meet-ups set' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'refunds', label: 'Refunds due' },
];

// Tabs whose number shows as a loud badge (they need the admin).
const LOUD: Tab[] = ['attention', 'payment_review', 'to_ship', 'pending', 'refunds'];

const TONE: Record<OrderStatus, string> = {
  pending: 'is-orange',
  confirmed: 'is-blue',
  awaiting_payment: 'is-orange',
  payment_review: 'is-orange',
  to_ship: 'is-blue',
  shipped: 'is-blue',
  completed: 'is-green',
  cancelled: '',
};

const inTab = (o: AdminOrder, tab: Tab): boolean => {
  if (tab === 'all') return true;
  if (tab === 'attention') return Boolean(o.stale) || o.duplicateReferenceOf.length > 0;
  if (tab === 'refunds') return o.refund.status === 'due';
  return o.status === tab;
};

const AUTO_REFRESH_MS = 30_000;

@Component({
  selector: 'app-admin-orders-page',
  imports: [RouterLink, CurrencyPipe, DatePipe, StepDialog, RefundDialog, ProofDialog],
  templateUrl: './admin-orders-page.html',
  styleUrl: './admin-orders-page.css',
})
export class AdminOrdersPage {
  protected readonly orders = inject(AdminOrderService);

  /** ?tab=to_ship etc. (the dashboard links here) */
  readonly tab = input<Tab>();

  protected readonly tabs = TABS;
  protected readonly loud = LOUD;
  protected readonly tone = TONE;
  protected readonly labels = STATUS_LABELS;
  protected readonly currencyCode = CURRENCY_CODE;
  protected readonly actionsFor = actionsFor;

  protected readonly query = signal('');
  protected readonly notice = signal('');
  protected readonly actionError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);

  // popups
  protected readonly asking = signal<{ order: AdminOrder; action: OrderAction } | null>(null);
  protected readonly refunding = signal<AdminOrder | null>(null);
  protected readonly viewingProof = signal<AdminOrder | null>(null);
  protected readonly dialogBusy = signal(false);
  protected readonly dialogError = signal<string | null>(null);

  protected readonly activeTab = computed<Tab>(() => this.tab() ?? 'all');

  protected readonly counts = computed(() => {
    const counts = {} as Record<Tab, number>;
    for (const t of TABS) counts[t.key] = this.orders.orders().filter((o) => inTab(o, t.key)).length;
    return counts;
  });

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.orders
      .orders()
      .filter((o) => inTab(o, this.activeTab()))
      .filter((o) => {
        if (!q) return true;
        const text = [
          o.reference,
          o.customer.name,
          o.customer.contactNumber,
          o.customer.email,
          o.payment.reference,
          o.delivery.city,
          o.meetup.location,
          ...o.items.flatMap((i) => [i.name, i.code]),
        ];
        return text.some((t) => (t ?? '').toLowerCase().includes(q));
      });
  });

  constructor() {
    void this.reload();
    // New orders show up without a manual reload.
    const timer = setInterval(() => void this.reload(), AUTO_REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected async reload(): Promise<void> {
    const before = this.orders.loaded() ? this.orders.orders().length : null;
    await this.orders.load();
    const arrived = before === null ? 0 : this.orders.orders().length - before;
    if (arrived > 0) this.notice.set(arrived === 1 ? 'A new order arrived.' : `${arrived} new orders arrived.`);
  }

  protected thumb(url: string): string {
    return cloudinaryUrl(url, 112);
  }

  protected address(o: AdminOrder): string {
    const d = o.delivery;
    return [d.line1, d.line2, d.city, d.region, d.postalCode].filter(Boolean).join(', ');
  }

  protected pieces(o: AdminOrder): number {
    return o.items.reduce((sum, i) => sum + i.quantity, 0);
  }

  protected press(order: AdminOrder, action: OrderAction): void {
    if (action.ask) {
      this.dialogError.set(null);
      this.asking.set({ order, action });
    } else {
      void this.move(order, action, '');
    }
  }

  protected async move(order: AdminOrder, action: OrderAction, note: string): Promise<void> {
    this.notice.set('');
    this.actionError.set(null);
    this.busyId.set(order._id);
    this.dialogBusy.set(true);
    try {
      const updated = await this.orders.setStatus(order._id, action.to, note);
      this.asking.set(null);
      this.notice.set(`${order.reference}: ${updated.statusLabel}.${updated.refund.status === 'due' ? ' A refund is now due.' : ''}`);
      document.getElementById('admin-main')?.focus();
    } catch (err) {
      const message = this.messageFor(err);
      if (this.asking()) this.dialogError.set(message);
      else this.actionError.set(message);
      void this.orders.load(); // show what the order looks like now
    } finally {
      this.busyId.set(null);
      this.dialogBusy.set(false);
    }
  }

  protected async recordRefund(order: AdminOrder, refund: { amount: number; reference: string; note: string }): Promise<void> {
    this.dialogBusy.set(true);
    this.dialogError.set(null);
    try {
      await this.orders.recordRefund(order._id, refund);
      this.refunding.set(null);
      this.notice.set(`${order.reference}: refund recorded.`);
    } catch (err) {
      this.dialogError.set(this.messageFor(err));
    } finally {
      this.dialogBusy.set(false);
    }
  }

  protected openRefund(order: AdminOrder): void {
    this.dialogError.set(null);
    this.refunding.set(order);
  }

  private messageFor(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if ((err.status === 409 || err.status === 404) && typeof err.error?.message === 'string') return err.error.message;
      if (err.status === 400 && Array.isArray(err.error?.errors)) return (err.error.errors as string[]).join(' ');
      if (err.status === 401) return 'Your session expired. Log in again.';
      if (err.status === 0) return "Can't reach the server. Nothing was changed.";
    }
    return 'Something went wrong. Nothing was changed.';
  }
}
