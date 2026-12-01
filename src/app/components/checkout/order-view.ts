import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';

import { CURRENCY_CODE } from '../shop-window/currency';
import { PATHS, STATUS_LABELS, TrackedOrder } from './order.model';

/** A buyer's order: progress steps, items with their line codes, and the history. */
@Component({
  selector: 'app-order-view',
  imports: [CurrencyPipe, DatePipe],
  template: `
    @let o = order();
    <section class="card" aria-labelledby="order-ref">
      <div class="head">
        <div>
          <p class="kicker">{{ o.fulfilment === 'delivery' ? 'Delivery' : 'Meet-up' }} order</p>
          <h2 id="order-ref" class="ref">{{ o.reference }}</h2>
        </div>
        <span class="pill" [class.done]="o.status === 'completed'" [class.cancelled]="o.status === 'cancelled'">
          {{ o.statusLabel }}
        </span>
      </div>

      @if (o.status !== 'cancelled') {
        <ol class="steps" aria-label="Progress">
          @for (step of steps(); track step.status) {
            <li [class.reached]="step.reached" [attr.aria-current]="step.current ? 'step' : null">
              <span class="dot" aria-hidden="true"></span>
              <span>{{ step.label }}</span>
              @if (step.current) {
                <span class="sr-only">(current step)</span>
              }
            </li>
          }
        </ol>
      } @else {
        <p class="note">
          This order was cancelled.
          @if (o.refund.status === 'due') {
            Your payment of {{ o.refund.amount | currency: currencyCode : 'symbol-narrow' }} will be refunded.
          } @else if (o.refund.status === 'done') {
            Your refund of {{ o.refund.amount | currency: currencyCode : 'symbol-narrow' }} was sent.
          }
        </p>
      }

      <p class="where">
        @if (o.meetup) {
          Meet-up at <b>{{ o.meetup.location }}</b>. Pay in cash when we meet.
        } @else if (o.delivery) {
          Delivery to {{ o.delivery.city }}.
        }
      </p>

      <h3>Items</h3>
      <ul class="items">
        @for (item of o.items; track item.code) {
          <li>
            <span>
              {{ item.name }} · size {{ item.size }} · × {{ item.quantity }}
              <span class="code">{{ item.code }}</span>
            </span>
            <span class="money">{{ item.price * item.quantity | currency: currencyCode : 'symbol-narrow' }}</span>
          </li>
        }
      </ul>
      <p class="total">Total <span class="money">{{ o.total | currency: currencyCode : 'symbol-narrow' }}</span></p>

      <h3>History</h3>
      <ol class="history">
        @for (h of history(); track $index) {
          <li>
            <span class="when">{{ h.at | date: 'MMM d, y · h:mm a' }}</span>
            <span><b>{{ h.label }}</b>@if (h.note) { — {{ h.note }} }</span>
          </li>
        }
      </ol>
    </section>
  `,
  styles: `
    .card { padding: 24px; border: 1px solid var(--line); border-radius: 16px; background: var(--panel); }
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
    .ref { margin: 0; font-family: var(--mono); font-size: 1.5rem; font-weight: 500; letter-spacing: 0.06em; }
    .pill {
      padding: 6px 14px;
      border: 1px solid var(--accent);
      border-radius: 999px;
      color: var(--accent);
      font-family: var(--mono);
      font-size: 0.68rem;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .pill.done { border-color: var(--ok); color: var(--ok); }
    .pill.cancelled { border-color: var(--line-strong); color: var(--muted); }
    .steps { display: flex; gap: 6px; margin: 22px 0 10px; padding: 0; list-style: none; }
    .steps li {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: 0.72rem;
      color: var(--muted);
    }
    .dot { height: 3px; border-radius: 2px; background: var(--line-strong); }
    .reached { color: #fff; }
    .reached .dot { background: var(--accent); }
    .note, .where { color: var(--text); }
    h3 {
      margin: 22px 0 8px;
      font-family: var(--mono);
      font-size: 0.66rem;
      font-weight: 400;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .items, .history { margin: 0; padding: 0; list-style: none; }
    .items li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line); }
    .code { display: block; margin-top: 2px; font-family: var(--mono); font-size: 0.7rem; color: var(--muted); }
    .money { font-family: var(--mono); }
    .total { display: flex; justify-content: space-between; margin: 12px 0 0; font-weight: 600; }
    .total .money { color: var(--accent); }
    .history li { display: flex; gap: 14px; padding: 6px 0; font-size: 0.88rem; color: var(--text); }
    .when { flex: none; width: 170px; font-family: var(--mono); font-size: 0.72rem; color: var(--muted); }
    @media (max-width: 560px) {
      .steps { flex-direction: column; }
      .history li { flex-direction: column; gap: 2px; }
    }
  `,
})
export class OrderView {
  readonly order = input.required<TrackedOrder>();

  protected readonly currencyCode = CURRENCY_CODE;

  /** The usual path of this kind of order, marking the steps already reached. */
  protected readonly steps = computed(() => {
    const o = this.order();
    const path = PATHS[o.fulfilment];
    const at = path.indexOf(o.status);
    return path.map((status, i) => ({ status, label: STATUS_LABELS[status], reached: i <= at, current: i === at }));
  });

  /** Newest first. */
  protected readonly history = computed(() => [...this.order().history].reverse());
}
