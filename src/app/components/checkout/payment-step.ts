import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';

import { CURRENCY_CODE } from '../shop-window/currency';
import { TrackedOrder } from './order.model';
import { OrderKey, OrderService } from './order.service';
import { ShopSettingsService } from './shop-settings.service';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * The payment step of a delivery order: the shop's QR and account, then the screenshot upload.
 * Shown while the order waits for payment or while the shop checks it.
 */
@Component({
  selector: 'app-payment-step',
  imports: [CurrencyPipe],
  template: `
    @if (order().status === 'awaiting_payment' || order().status === 'payment_review') {
      <section class="pay" aria-labelledby="pay-title">
        <p class="kicker">Payment</p>
        <h2 id="pay-title">
          {{ order().status === 'awaiting_payment' ? 'Pay to confirm your order' : 'We are checking your payment' }}
        </h2>

        @if (order().payment.rejectedReason) {
          <p class="banner bad" role="alert">
            We could not accept your last screenshot: {{ order().payment.rejectedReason }} Please send a new one.
          </p>
        }

        @if (order().status === 'payment_review') {
          <p class="lead">
            Thanks, we got your screenshot. We check payments within the day, then your order moves to
            <b>To ship</b>. Sent the wrong picture? You can send a new one below.
          </p>
        }

        <div class="grid">
          <div class="qr-box">
            @if (payment()?.qrImage) {
              <img class="qr" [src]="payment()!.qrImage" [alt]="'QR code for paying ' + (payment()!.accountName || 'the shop')" />
            } @else {
              <p class="hint">The shop's QR code isn't set up yet. Message us and we'll send the payment details.</p>
            }
          </div>

          <dl class="details">
            <div><dt>Amount to pay</dt><dd class="amount">{{ order().total | currency: currencyCode : 'symbol-narrow' }}</dd></div>
            <div><dt>Pay with</dt><dd>{{ payment()?.channel || 'GCash' }}</dd></div>
            @if (payment()?.accountName) {
              <div><dt>Account name</dt><dd>{{ payment()!.accountName }}</dd></div>
            }
            @if (payment()?.accountNumber) {
              <div><dt>Account number</dt><dd class="mono">{{ payment()!.accountNumber }}</dd></div>
            }
            <div><dt>Put this in the message</dt><dd class="mono">{{ order().reference }}</dd></div>
            @if (payment()?.instructions) {
              <p class="hint">{{ payment()!.instructions }}</p>
            }
          </dl>
        </div>

        <form class="upload" (submit)="$event.preventDefault(); send()" novalidate>
          <div class="field">
            <label for="proof-file">Screenshot of your payment</label>
            <input
              id="proof-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-describedby="proof-file-hint"
              [attr.aria-invalid]="!!fileError()"
              (change)="pick($any($event.target))"
            />
            <p class="hint" id="proof-file-hint">JPG, PNG or WebP, up to 5 MB. Only the shop can see it.</p>
            @if (fileError()) {
              <p class="error" role="alert">{{ fileError() }}</p>
            }
          </div>
          <div class="field">
            <label for="proof-ref">Reference number from your receipt (optional)</label>
            <input
              id="proof-ref"
              type="text"
              maxlength="60"
              autocomplete="off"
              [value]="paymentReference()"
              (input)="paymentReference.set($any($event.target).value)"
            />
          </div>

          @if (sendError()) {
            <p class="error" role="alert">{{ sendError() }}</p>
          }
          <p class="sent" role="status">{{ sentNotice() }}</p>

          <button type="submit" class="btn-solid" [disabled]="sending()">
            {{ sending() ? 'Sending…' : order().status === 'payment_review' ? 'Send a new screenshot' : 'Send screenshot' }}
          </button>
        </form>
      </section>
    }
  `,
  styles: `
    .pay {
      margin: 0 0 32px;
      padding: 24px;
      border: 1px solid var(--accent);
      border-radius: 16px;
      background: var(--panel);
    }
    h2 { margin: 0 0 14px; font-family: var(--display); font-size: 1.6rem; font-weight: 400; text-transform: uppercase; }
    .lead { color: var(--text); line-height: 1.6; }
    .banner { padding: 12px 14px; border-radius: 10px; }
    .bad { border: 1px solid rgba(255, 107, 107, 0.4); background: rgba(255, 107, 107, 0.12); color: #ffc2c2; }
    .grid { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 24px; align-items: start; margin: 18px 0 22px; }
    .qr-box { padding: 12px; border-radius: 12px; background: #fff; }
    .qr-box .hint { color: #333; }
    .qr { display: block; width: 100%; height: auto; }
    .details { margin: 0; }
    .details div { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line); }
    dt { color: var(--muted); font-size: 0.85rem; }
    dd { margin: 0; text-align: right; }
    .amount { font-family: var(--mono); font-size: 1.2rem; color: var(--accent); }
    .mono { font-family: var(--mono); }
    .field { margin-bottom: 14px; }
    label { display: block; margin-bottom: 6px; }
    input[type='text'] { width: 100%; }
    .hint { margin: 6px 0 0; font-size: 0.8rem; }
    .error { margin: 6px 0 10px; font-size: 0.85rem; }
    .sent:empty { display: none; }
    .sent { color: var(--ok); }
    @media (max-width: 620px) { .grid { grid-template-columns: 1fr; } .qr-box { max-width: 240px; } }
  `,
})
export class PaymentStep {
  private readonly orders = inject(OrderService);
  private readonly shopSettings = inject(ShopSettingsService);

  readonly order = input.required<TrackedOrder>();
  readonly orderKey = input.required<OrderKey>();

  /** Emits the order after a screenshot was accepted, so the parent can show its new status. */
  readonly updated = output<TrackedOrder>();

  protected readonly currencyCode = CURRENCY_CODE;
  protected readonly payment = computed(() => this.shopSettings.settings()?.payment ?? null);

  protected readonly file = signal<File | null>(null);
  protected readonly paymentReference = signal('');
  protected readonly fileError = signal<string | null>(null);
  protected readonly sendError = signal<string | null>(null);
  protected readonly sentNotice = signal('');
  protected readonly sending = signal(false);

  constructor() {
    if (!this.shopSettings.settings()) void this.shopSettings.load();
  }

  protected pick(input: HTMLInputElement): void {
    const file = input.files?.[0] ?? null;
    this.fileError.set(null);
    this.file.set(null);
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      this.fileError.set('Choose a JPG, PNG or WebP image.');
      input.value = '';
      return;
    }
    if (file.size > MAX_BYTES) {
      this.fileError.set('That picture is bigger than 5 MB. Crop it or take a smaller screenshot.');
      input.value = '';
      return;
    }
    this.file.set(file);
  }

  protected async send(): Promise<void> {
    this.sendError.set(null);
    this.sentNotice.set('');
    const file = this.file();
    if (!file) {
      this.fileError.set('Choose the screenshot of your payment first.');
      document.getElementById('proof-file')?.focus();
      return;
    }
    this.sending.set(true);
    try {
      const updated = await this.orders.sendPaymentProof(this.orderKey(), file, this.paymentReference().trim());
      this.sentNotice.set('Screenshot sent. We will check it soon.');
      this.file.set(null);
      this.updated.emit(updated);
    } catch (err) {
      this.sendError.set(this.messageFor(err));
    } finally {
      this.sending.set(false);
    }
  }

  private messageFor(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 400 && Array.isArray(err.error?.errors)) return (err.error.errors as string[]).join(' ');
      if ((err.status === 409 || err.status === 429 || err.status === 404) && typeof err.error?.message === 'string') {
        return err.error.message;
      }
      if (err.status === 0) return "Can't reach the server. Try again.";
    }
    return 'Something went wrong. Try again.';
  }
}
