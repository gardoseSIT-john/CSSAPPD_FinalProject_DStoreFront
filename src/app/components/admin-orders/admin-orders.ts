import { Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { OrderService } from '../order.service';
import { Order, OrderStatus, STATUS_LABEL, orderTotal } from '../order.model';

type Tab = 'all' | OrderStatus;

const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'unpaid', label: 'Unpaid' },
  { key: 'to_ship', label: 'To Ship' },
  { key: 'shipping', label: 'Shipping' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'failed', label: 'Failed Delivery' },
  { key: 'cancelled', label: 'Cancellation' },
  { key: 'returned', label: 'Return or Refund' },
];

interface Action {
  to: OrderStatus;
  label: string;
  kind: 'primary' | 'plain' | 'danger';
  confirm?: string;
}

// the buttons each order gets, based on where it is now
const ACTIONS: Record<OrderStatus, Action[]> = {
  unpaid: [
    { to: 'to_ship', label: 'Mark as paid', kind: 'primary' },
    { to: 'cancelled', label: 'Cancel', kind: 'danger', confirm: 'Cancel this order? Its stock goes back to the product.' },
  ],
  to_ship: [
    { to: 'shipping', label: 'Ship order', kind: 'primary' },
    { to: 'cancelled', label: 'Cancel', kind: 'danger', confirm: 'Cancel this order? Its stock goes back to the product.' },
  ],
  shipping: [
    { to: 'delivered', label: 'Mark delivered', kind: 'primary' },
    { to: 'failed', label: 'Failed delivery', kind: 'danger', confirm: 'Mark as failed delivery? Its stock goes back to the product.' },
  ],
  delivered: [
    { to: 'returned', label: 'Return / Refund', kind: 'plain', confirm: 'Mark this order as returned and refunded? Its stock goes back to the product.' },
  ],
  failed: [],
  cancelled: [],
  returned: [],
};

const TONE: Record<OrderStatus, string> = {
  unpaid: 'is-orange',
  to_ship: 'is-blue',
  shipping: 'is-blue',
  delivered: 'is-green',
  failed: 'is-red',
  cancelled: '',
  returned: 'is-red',
};

@Component({
  selector: 'app-admin-orders',
  imports: [RouterLink, CurrencyPipe, DatePipe],
  templateUrl: './admin-orders.html',
  styleUrl: './admin-orders.css',
})
export class AdminOrders {
  private readonly service = inject(OrderService);

  protected readonly tabs = TABS;
  protected readonly actions = ACTIONS;
  protected readonly label = STATUS_LABEL;
  protected readonly tone = TONE;
  protected readonly total = orderTotal;

  protected readonly orders = signal<Order[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly busy = signal<string | null>(null); // id of the order being updated
  protected readonly query = signal('');

  protected readonly tab = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((p) => (p.get('tab') as Tab | null) ?? 'all')),
    { initialValue: 'all' as Tab },
  );

  protected readonly counts = computed(() => {
    const c: Record<string, number> = { all: this.orders().length };
    for (const o of this.orders()) c[o.status] = (c[o.status] ?? 0) + 1;
    return c;
  });

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const tab = this.tab();
    return this.orders()
      .filter((o) => tab === 'all' || o.status === tab)
      .filter(
        (o) =>
          !q ||
          [o._id, o.customerName, o.contact, o.dropOff, o.product?.name ?? '']
            .some((text) => (text ?? '').toLowerCase().includes(q)),
      );
  });

  constructor() {
    this.service.getAll().subscribe({
      next: (list) => {
        this.orders.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load orders. Is the backend running?');
        this.loading.set(false);
      },
    });
  }

  protected shortId(id: string) {
    return '#' + id.slice(-8).toUpperCase();
  }

  protected move(o: Order, action: Action) {
    if (action.confirm && !confirm(action.confirm)) return;
    this.busy.set(o._id);
    this.error.set('');
    this.service.setStatus(o._id, action.to).subscribe({
      next: (updated) => {
        this.orders.update((list) => list.map((x) => (x._id === updated._id ? updated : x)));
        this.busy.set(null);
      },
      error: (e) => {
        this.error.set(e.error?.error ?? 'Could not update the order. Is the backend running?');
        this.busy.set(null);
      },
    });
  }
}
