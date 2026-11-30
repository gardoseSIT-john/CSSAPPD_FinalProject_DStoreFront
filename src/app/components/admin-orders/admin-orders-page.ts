import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';

import { PAYMENT_METHODS } from '../checkout/payment-methods';
import { ConfirmDialog } from '../dialog/confirm-dialog';
import { CURRENCY_CODE } from '../shop-window/currency';
import { AdminOrder, OrderStatus } from './admin-order.model';
import { AdminOrderService } from './admin-order.service';

interface Tab {
  id: OrderStatus;
  label: string;
}

const TABS: Tab[] = [
  { id: 'pending', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

const AUTO_REFRESH_MS = 30_000;

@Component({
  selector: 'app-admin-orders-page',
  imports: [CurrencyPipe, DatePipe, ConfirmDialog],
  template: `
    <main>
      <h1 #pageHeading tabindex="-1">Orders</h1>

      <div class="toolbar">
        <button type="button" [disabled]="orders.loading()" (click)="reload()">Refresh</button>
        @if (orders.lastUpdated(); as updated) {
          <span class="muted">Last updated {{ updated | date: 'shortTime' }}. Refreshes every 30 seconds.</span>
        }
      </div>

      <!-- Announces what happened after an action, or when new orders arrive. -->
      <p role="status">{{ notice() }}</p>
      @if (actionError()) {
        <p class="error" role="alert">{{ actionError() }}</p>
      }
      @if (orders.error()) {
        <p class="error" role="alert">{{ orders.error() }}</p>
        <button type="button" (click)="reload()">Retry</button>
      }

      @if (!orders.loaded() && !orders.error()) {
        <p role="status">Loading orders…</p>
      } @else if (orders.loaded()) {
        <div role="tablist" aria-label="Order status" (keydown)="onTabKey($event)">
          @for (tab of tabs; track tab.id) {
            <button
              type="button"
              role="tab"
              [id]="'tab-' + tab.id"
              [attr.aria-selected]="active() === tab.id"
              [attr.aria-controls]="'panel-' + tab.id"
              [attr.tabindex]="active() === tab.id ? 0 : -1"
              (click)="active.set(tab.id)"
            >
              {{ tab.label }} ({{ counts()[tab.id] }})
            </button>
          }
        </div>

        <div role="tabpanel" tabindex="0" [id]="'panel-' + active()" [attr.aria-labelledby]="'tab-' + active()">
          @if (visibleOrders().length === 0) {
            <p>No orders here.</p>
          } @else {
            @for (order of visibleOrders(); track order._id) {
              <article class="order" [attr.aria-labelledby]="'order-' + order._id">
                <h2 [id]="'order-' + order._id">{{ order.reference }}</h2>
                <p class="muted">
                  Placed {{ order.createdAt | date: 'medium' }}
                  @if (order.status !== 'pending') {
                    · Last changed {{ order.updatedAt | date: 'medium' }}
                  }
                </p>

                <dl>
                  <dt>Customer</dt>
                  <dd>{{ order.customer.name }}</dd>

                  <dt>Contact</dt>
                  <dd>
                    {{ order.customer.contactNumber }}
                    @if (order.customer.email) {
                      <br />{{ order.customer.email }}
                    }
                  </dd>

                  <dt>Delivery address</dt>
                  <dd>
                    {{ address(order) }}
                    @if (order.delivery.notes) {
                      <br />Notes: {{ order.delivery.notes }}
                    }
                  </dd>

                  <dt>Payment</dt>
                  <dd>
                    {{ paymentLabel(order) }}
                    @if (order.payment.reference) {
                      · Reference {{ order.payment.reference }}
                    }
                  </dd>
                </dl>

                <h3>Items</h3>
                <ul class="items">
                  @for (item of order.items; track item.product) {
                    <li>
                      <span>{{ item.name }} (size {{ item.size }})</span>
                      <span>{{ item.price | currency: currencyCode : 'symbol-narrow' }}</span>
                    </li>
                  }
                </ul>
                <p class="total">Total: {{ order.total | currency: currencyCode : 'symbol-narrow' }}</p>

                @if (order.status === 'pending') {
                  <div class="actions">
                    <button
                      type="button"
                      [disabled]="busyId() === order._id"
                      [attr.aria-label]="'Confirm order ' + order.reference"
                      (click)="act(order, 'confirmed')"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      [disabled]="busyId() === order._id"
                      [attr.aria-label]="'Cancel order ' + order.reference"
                      (click)="askCancel(order)"
                    >
                      Cancel
                    </button>
                  </div>
                } @else if (order.status === 'confirmed') {
                  <div class="actions">
                    <button
                      type="button"
                      [disabled]="busyId() === order._id"
                      [attr.aria-label]="'Complete order ' + order.reference"
                      (click)="act(order, 'completed')"
                    >
                      Complete
                    </button>
                    <button
                      type="button"
                      [disabled]="busyId() === order._id"
                      [attr.aria-label]="'Cancel order ' + order.reference"
                      (click)="askCancel(order)"
                    >
                      Cancel
                    </button>
                  </div>
                }
              </article>
            }
          }
        </div>
      }

      @if (cancelTarget(); as target) {
        <app-confirm-dialog
          title="Cancel this order?"
          [message]="'Cancel order ' + target.reference + '? Its items will go back on sale.'"
          confirmLabel="Cancel order"
          cancelLabel="Keep order"
          [busy]="cancelling()"
          [error]="cancelError()"
          (confirmed)="confirmCancel(target)"
          (cancelled)="cancelTarget.set(null)"
        />
      }
    </main>
  `,
  styles: `
    .toolbar { display: flex; align-items: center; gap: 1rem; margin: 0.5rem 0 1rem; }
    .muted { color: #595959; font-size: 0.875rem; }
    .error { color: #b00020; }
    [role='tablist'] { display: flex; flex-wrap: wrap; gap: 0.25rem; border-bottom: 2px solid #d0d0d0; }
    [role='tab'] {
      padding: 0.5rem 1rem;
      border: 1px solid transparent;
      border-bottom: none;
      background: none;
      cursor: pointer;
    }
    [role='tab'][aria-selected='true'] {
      border-color: #d0d0d0;
      background: #1f3864;
      color: #fff;
    }
    [role='tabpanel'] { padding-top: 1rem; }
    .order { margin-bottom: 1.5rem; padding: 1rem; border: 1px solid #d0d0d0; border-radius: 6px; }
    .order h2 { margin: 0; font-size: 1.15rem; }
    .order h3 { margin: 1rem 0 0.25rem; font-size: 1rem; }
    dl { display: grid; grid-template-columns: max-content 1fr; gap: 0.25rem 1rem; margin: 0.75rem 0; }
    dt { font-weight: 600; }
    dd { margin: 0; }
    .items { margin: 0; padding: 0; list-style: none; }
    .items li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.15rem 0; }
    .total { font-weight: 600; }
    .actions { display: flex; gap: 0.5rem; }
  `,
})
export class AdminOrdersPage {
  private readonly injector = inject(Injector);
  protected readonly orders = inject(AdminOrderService);

  protected readonly tabs = TABS;
  protected readonly currencyCode = CURRENCY_CODE;

  /** The tab that is open. A refresh never changes it. */
  protected readonly active = signal<OrderStatus>('pending');

  protected readonly notice = signal('');
  protected readonly actionError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);

  protected readonly cancelTarget = signal<AdminOrder | null>(null);
  protected readonly cancelling = signal(false);
  protected readonly cancelError = signal<string | null>(null);

  private readonly heading = viewChild<ElementRef<HTMLElement>>('pageHeading');

  /** How many orders are in each tab. */
  protected readonly counts = computed(() => {
    const totals: Record<OrderStatus, number> = { pending: 0, confirmed: 0, completed: 0, cancelled: 0 };
    for (const order of this.orders.orders()) {
      totals[order.status]++;
    }
    return totals;
  });

  protected readonly visibleOrders = computed(() =>
    this.orders.orders().filter((order) => order.status === this.active()),
  );

  constructor() {
    void this.reload();

    // New orders show up without a manual reload.
    const timer = setInterval(() => void this.reload(), AUTO_REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Reloads the orders. If more pending orders have arrived since the last load, announces it. */
  protected async reload(): Promise<void> {
    const alreadyLoaded = this.orders.loaded();
    const pendingBefore = this.counts().pending;

    await this.orders.load();

    const arrived = this.counts().pending - pendingBefore;
    if (alreadyLoaded && !this.orders.error() && arrived > 0) {
      this.notice.set(arrived === 1 ? 'A new order arrived.' : `${arrived} new orders arrived.`);
    }
  }

  /** Arrow keys, Home and End move between the tabs. */
  protected onTabKey(event: KeyboardEvent): void {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();

    const current = TABS.findIndex((tab) => tab.id === this.active());
    let next = current;
    if (event.key === 'ArrowRight') next = (current + 1) % TABS.length;
    if (event.key === 'ArrowLeft') next = (current - 1 + TABS.length) % TABS.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = TABS.length - 1;

    const id = TABS[next].id;
    this.active.set(id);
    document.getElementById(`tab-${id}`)?.focus();
  }

  protected address(order: AdminOrder): string {
    const d = order.delivery;
    return [d.line1, d.line2, d.city, d.region, d.postalCode].filter((part) => part).join(', ');
  }

  protected paymentLabel(order: AdminOrder): string {
    return PAYMENT_METHODS.find((m) => m.id === order.payment.method)?.label ?? order.payment.method;
  }

  /** Confirm or Complete. */
  protected async act(order: AdminOrder, status: 'confirmed' | 'completed'): Promise<void> {
    this.notice.set('');
    this.actionError.set(null);
    this.busyId.set(order._id);
    try {
      await this.orders.setStatus(order._id, status);
      this.notice.set(
        status === 'confirmed'
          ? `Order ${order.reference} confirmed.`
          : `Order ${order.reference} completed. Its items are now sold.`,
      );
      this.focusHeading();
    } catch (err) {
      this.actionError.set(this.messageFor(err));
      void this.orders.load(); // show what the order looks like now
    } finally {
      this.busyId.set(null);
    }
  }

  protected askCancel(order: AdminOrder): void {
    this.cancelError.set(null);
    this.cancelTarget.set(order);
  }

  protected async confirmCancel(order: AdminOrder): Promise<void> {
    this.notice.set('');
    this.cancelling.set(true);
    this.cancelError.set(null);
    try {
      await this.orders.setStatus(order._id, 'cancelled');
      this.cancelTarget.set(null);
      this.notice.set(`Order ${order.reference} cancelled. Its items are back on sale.`);
      this.focusHeading();
    } catch (err) {
      this.cancelError.set(this.messageFor(err));
      void this.orders.load();
    } finally {
      this.cancelling.set(false);
    }
  }

  // The button that was pressed disappears when the order moves to another tab,
  // so put focus on the page heading instead of losing it.
  private focusHeading(): void {
    afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
  }

  private messageFor(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 409 && typeof err.error?.message === 'string') return err.error.message;
      if (err.status === 401) return 'Your session expired. Log in again.';
      if (err.status === 404) return 'That order no longer exists.';
      if (err.status === 0) return "Can't reach the server. Nothing was changed.";
    }
    return 'Something went wrong. Nothing was changed.';
  }
}
