import { Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../auth.service';
import { ProductService } from '../product.service';
import { OrderService } from '../order.service';
import { Order, OrderStatus, SALE_STATUSES, orderTotal, sameDay } from '../order.model';
import { Product } from '../product.model';

const LOW_STOCK = 5;

@Component({
  selector: 'app-admin-dashboard',
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.css',
})
export class AdminDashboard {
  private readonly productService = inject(ProductService);
  private readonly orderService = inject(OrderService);

  protected readonly username = inject(AuthService).username;
  protected readonly greeting = greetingFor(new Date().getHours());
  protected readonly lowStock = LOW_STOCK;

  protected readonly failed = signal(false);
  private readonly data = toSignal(
    forkJoin({
      products: this.productService.adminGetAll(),
      orders: this.orderService.getAll(),
    }).pipe(
      catchError(() => {
        this.failed.set(true);
        return of({ products: [] as Product[], orders: [] as Order[] });
      }),
    ),
  );

  protected readonly loading = computed(() => this.data() === undefined);
  private readonly products = computed(() => this.data()?.products ?? []);
  private readonly orders = computed(() => this.data()?.orders ?? []);

  private readonly count = computed(() => {
    const c: Partial<Record<OrderStatus, number>> = {};
    for (const o of this.orders()) c[o.status] = (c[o.status] ?? 0) + 1;
    return (s: OrderStatus) => c[s] ?? 0;
  });

  protected readonly tasks = computed(() => {
    const n = this.count();
    return [
      { label: 'Unpaid Orders', tab: 'unpaid', value: n('unpaid') },
      { label: 'To Ship', tab: 'to_ship', value: n('to_ship') },
      { label: 'Shipping', tab: 'shipping', value: n('shipping') },
      { label: 'Failed Delivery', tab: 'failed', value: n('failed') },
      { label: 'Returns', tab: 'returned', value: n('returned') },
    ];
  });

  protected readonly productRows = computed(() => {
    const list = this.products();
    return [
      { label: 'Out of stock', tab: 'soldout', value: list.filter((p) => p.stock <= 0).length, urgent: true },
      { label: `Low stock (${LOW_STOCK} or less)`, tab: 'all', value: list.filter((p) => p.stock > 0 && p.stock <= LOW_STOCK).length, urgent: false },
      { label: 'Hidden from store', tab: 'inactive', value: list.filter((p) => !p.active).length, urgent: false },
      { label: 'All products', tab: 'all', value: list.length, urgent: false },
    ];
  });

  protected readonly orderRows = computed(() => {
    const n = this.count();
    const today = new Date();
    return [
      { label: 'New today', tab: 'all', value: this.orders().filter((o) => sameDay(new Date(o.createdAt), today)).length },
      { label: 'Delivered', tab: 'delivered', value: n('delivered') },
      { label: 'Cancelled', tab: 'cancelled', value: n('cancelled') },
      { label: 'All orders', tab: 'all', value: this.orders().length },
    ];
  });

  // ---- Business Advisor: paid sales over the last 7 days ----
  protected readonly today = computed(() => {
    const now = new Date();
    const todays = this.orders().filter((o) => sameDay(new Date(o.createdAt), now));
    const sales = todays.filter((o) => SALE_STATUSES.includes(o.status));
    const revenue = sales.reduce((sum, o) => sum + orderTotal(o), 0);
    return { revenue, orders: todays.length, average: sales.length ? revenue / sales.length : 0 };
  });

  protected readonly week = computed(() => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return d;
    });
    const sales = this.orders().filter((o) => SALE_STATUSES.includes(o.status));
    const values = days.map((d) =>
      sales.filter((o) => sameDay(new Date(o.createdAt), d)).reduce((sum, o) => sum + orderTotal(o), 0),
    );
    const max = Math.max(...values, 1);
    return days.map((d, i) => ({
      label: i === 6 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
      value: values[i],
      height: Math.round((values[i] / max) * 100),
    }));
  });

  // ---- Store health checklist ----
  protected readonly health = computed(() => {
    const n = this.count();
    const delivered = n('delivered');
    const tried = delivered + n('failed');
    const placed = this.orders().length;
    return {
      deliveryRate: tried ? Math.round((delivered / tried) * 100) : 100,
      cancelRate: placed ? Math.round((n('cancelled') / placed) * 100) : 0,
      checks: [
        { label: 'Ship every paid order', done: n('to_ship') === 0 },
        { label: 'No sold-out products', done: this.products().every((p) => p.stock > 0) },
        { label: 'Collect payment on unpaid orders', done: n('unpaid') === 0 },
      ],
    };
  });

  protected readonly checksDone = computed(() => this.health().checks.filter((c) => c.done).length);
}

function greetingFor(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
