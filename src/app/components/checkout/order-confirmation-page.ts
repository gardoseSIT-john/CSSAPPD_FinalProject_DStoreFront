import { afterNextRender, Component, ElementRef, inject, Injector, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { TrackedOrder } from './order.model';
import { OrderKey, OrderService } from './order.service';
import { OrderView } from './order-view';
import { PaymentStep } from './payment-step';

@Component({
  selector: 'app-order-confirmation-page',
  imports: [RouterLink, OrderView, PaymentStep],
  template: `
    <main class="wrap done">
      <p class="kicker">Order placed</p>
      <h1 #pageHeading tabindex="-1" class="page-title">Thank you, your order is placed</h1>

      <p class="label">Your order reference</p>
      <p class="reference">{{ ref() }}</p>
      <p class="lead">
        Keep this number. With it and your contact number you can check your order any time on
        <a [routerLink]="['/track']" [queryParams]="{ ref: ref() }">Track order</a>.
      </p>

      @if (order(); as o) {
        @if (key(); as k) {
          <app-payment-step [order]="o" [orderKey]="k" (updated)="order.set($event)" />
        }

        @if (o.fulfilment === 'meetup') {
          <section class="next" aria-labelledby="next-title">
            <h2 id="next-title">What happens next</h2>
            <ol>
              <li>We message you on the number you gave us to agree on a day and time.</li>
              <li>Your items are set aside for you.</li>
              <li>You pay in cash when we meet at {{ o.meetup?.location }}.</li>
            </ol>
          </section>
        }

        <app-order-view [order]="o" />
      } @else if (loadError()) {
        <p class="error" role="alert">{{ loadError() }}</p>
      } @else if (key()) {
        <p role="status">Loading your order…</p>
      }

      <p class="more"><a class="btn-ghost" routerLink="/" fragment="shop">Continue shopping</a></p>
    </main>
  `,
  styles: `
    .done { max-width: 820px; padding-top: 64px; padding-bottom: 110px; }
    .label {
      margin: 0 0 10px;
      font-family: var(--mono);
      font-size: 0.66rem;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .reference {
      display: inline-block;
      margin: 0 0 12px;
      padding: 14px 22px;
      border: 1px solid var(--accent);
      border-radius: 12px;
      font-family: var(--mono);
      font-size: 1.6rem;
      letter-spacing: 0.08em;
      color: var(--accent);
    }
    .lead { margin: 0 0 32px; color: var(--text); line-height: 1.6; }
    .lead a { color: #fff; }
    .next {
      margin-bottom: 32px;
      padding: 22px 24px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--panel);
    }
    h2 { margin: 0 0 12px; font-family: var(--display); font-size: 1.45rem; font-weight: 400; text-transform: uppercase; }
    ol { margin: 0; padding-left: 20px; line-height: 1.8; color: var(--text); }
    .more { margin-top: 36px; }
  `,
})
export class OrderConfirmationPage {
  private readonly injector = inject(Injector);
  private readonly orders = inject(OrderService);

  /** Filled from the :ref in /order-confirmation/:ref. */
  readonly ref = input<string>();

  protected readonly key = signal<OrderKey | null>(null);
  protected readonly order = signal<TrackedOrder | null>(null);
  protected readonly loadError = signal<string | null>(null);

  private readonly heading = viewChild<ElementRef<HTMLElement>>('pageHeading');

  constructor() {
    // New page after placing the order: move focus to its heading so screen readers start there.
    afterNextRender(
      () => {
        this.heading()?.nativeElement.focus();
        void this.load();
      },
      { injector: this.injector },
    );
  }

  private async load(): Promise<void> {
    // Only the tab that placed the order knows its contact number. Anyone else uses Track order.
    const key = this.orders.lastOrder(this.ref() ?? '');
    this.key.set(key);
    if (!key) return;
    try {
      this.order.set(await this.orders.track(key));
    } catch {
      this.loadError.set('Your order is placed, but its details could not be loaded. Use Track order to see it.');
    }
  }
}
