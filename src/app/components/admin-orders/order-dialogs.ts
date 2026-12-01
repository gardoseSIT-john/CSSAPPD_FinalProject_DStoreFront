import { CurrencyPipe } from '@angular/common';
import { Component, inject, input, OnDestroy, OnInit, output, signal, viewChild } from '@angular/core';

import { Dialog } from '../dialog/dialog';
import { CURRENCY_CODE } from '../shop-window/currency';
import { AdminOrder } from './admin-order.model';
import { AdminOrderService } from './admin-order.service';

/** "Are you sure?" with an optional note box. Emits (confirmed) with the note. */
@Component({
  selector: 'app-step-dialog',
  imports: [Dialog],
  template: `
    <app-dialog [title]="title()" [showClose]="false" (closed)="cancelled.emit()">
      <div class="adm">
        <p class="msg">{{ message() }}</p>
        @if (noteLabel()) {
          <label class="adm-label" [class.req]="noteRequired()" for="step-note">{{ noteLabel() }}</label>
          <textarea
            id="step-note"
            class="adm-input"
            rows="3"
            maxlength="300"
            [attr.aria-required]="noteRequired()"
            [attr.aria-invalid]="showNoteError()"
            [value]="note()"
            (input)="note.set($any($event.target).value)"
          ></textarea>
          @if (showNoteError()) {
            <p class="adm-error" role="alert">Write a short note for the buyer.</p>
          }
        }
        @if (error()) {
          <p class="adm-error" role="alert">{{ error() }}</p>
        }
        <div class="actions">
          <button type="button" class="adm-btn" autofocus (click)="dialog().close()">Back</button>
          <button type="button" class="adm-btn adm-btn-primary" [disabled]="busy()" (click)="confirm()">
            {{ busy() ? 'Saving…' : confirmLabel() }}
          </button>
        </div>
      </div>
    </app-dialog>
  `,
  styles: `
    .adm { background: none; }
    .msg { margin: 0 0 16px; color: var(--a-text); line-height: 1.6; }
    .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
  `,
})
export class StepDialog {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly noteLabel = input<string | undefined>(undefined);
  readonly noteRequired = input(false);
  readonly confirmLabel = input('Confirm');
  readonly busy = input(false);
  readonly error = input<string | null>(null);

  readonly confirmed = output<string>();
  readonly cancelled = output<void>();

  protected readonly dialog = viewChild.required(Dialog);
  protected readonly note = signal('');
  protected readonly tried = signal(false);

  protected showNoteError(): boolean {
    return this.tried() && this.noteRequired() && !this.note().trim();
  }

  protected confirm(): void {
    this.tried.set(true);
    if (this.showNoteError()) return;
    this.confirmed.emit(this.note().trim());
  }
}

/** Records the money sent back for a cancelled paid order. */
@Component({
  selector: 'app-refund-dialog',
  imports: [Dialog, CurrencyPipe],
  template: `
    <app-dialog title="Record refund" [showClose]="false" (closed)="cancelled.emit()">
      <div class="adm">
        <p class="msg">
          Order {{ order().reference }} was paid {{ order().total | currency: currencyCode : 'symbol-narrow' }}.
          Send the money back first, then record it here.
        </p>
        <div class="field">
          <label class="adm-label req" for="refund-amount">Amount sent back (₱)</label>
          <input
            id="refund-amount"
            class="adm-input"
            type="number"
            min="0.01"
            step="0.01"
            [max]="order().total"
            [value]="amount()"
            (input)="amount.set($any($event.target).valueAsNumber)"
          />
        </div>
        <div class="field">
          <label class="adm-label" for="refund-ref">Refund reference number</label>
          <input id="refund-ref" class="adm-input" type="text" maxlength="60" (input)="reference.set($any($event.target).value)" />
        </div>
        <div class="field">
          <label class="adm-label" for="refund-note">Note</label>
          <input id="refund-note" class="adm-input" type="text" maxlength="300" (input)="note.set($any($event.target).value)" />
        </div>
        @if (problem()) {
          <p class="adm-error" role="alert">{{ problem() }}</p>
        }
        <div class="actions">
          <button type="button" class="adm-btn" autofocus (click)="dialog().close()">Back</button>
          <button type="button" class="adm-btn adm-btn-primary" [disabled]="busy()" (click)="confirm()">
            {{ busy() ? 'Saving…' : 'Record refund' }}
          </button>
        </div>
      </div>
    </app-dialog>
  `,
  styles: `
    .adm { background: none; }
    .msg { margin: 0 0 16px; color: var(--a-text); line-height: 1.6; }
    .field + .field { margin-top: 14px; }
    .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
  `,
})
export class RefundDialog implements OnInit {
  readonly order = input.required<AdminOrder>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);

  readonly confirmed = output<{ amount: number; reference: string; note: string }>();
  readonly cancelled = output<void>();

  protected readonly dialog = viewChild.required(Dialog);
  protected readonly currencyCode = CURRENCY_CODE;
  protected readonly amount = signal(0);
  protected readonly reference = signal('');
  protected readonly note = signal('');
  protected readonly localError = signal<string | null>(null);

  protected problem(): string | null {
    return this.localError() ?? this.error();
  }

  ngOnInit(): void {
    this.amount.set(this.order().refund.amount || this.order().total);
  }

  protected confirm(): void {
    const amount = this.amount();
    if (!Number.isFinite(amount) || amount <= 0 || amount > this.order().total) {
      this.localError.set(`Enter an amount above 0 and at most ${this.order().total}.`);
      return;
    }
    this.localError.set(null);
    this.confirmed.emit({ amount, reference: this.reference().trim(), note: this.note().trim() });
  }
}

/** Shows the buyer's payment screenshot. It is fetched with the admin login and never has a public link. */
@Component({
  selector: 'app-proof-dialog',
  imports: [Dialog],
  template: `
    <app-dialog [title]="'Payment screenshot · ' + order().reference" [wide]="true" (closed)="closed.emit()">
      <div class="adm">
        @if (url()) {
          <img class="proof" [src]="url()" [alt]="'Payment screenshot sent for order ' + order().reference" />
        } @else if (error()) {
          <p class="adm-error" role="alert">{{ error() }}</p>
        } @else {
          <p role="status">Loading…</p>
        }
        <p class="adm-hint">
          Check the amount ({{ order().total }}), the account it went to, and the reference
          {{ order().payment.reference ? '(' + order().payment.reference + ')' : '' }} in your payment app before approving.
        </p>
      </div>
    </app-dialog>
  `,
  styles: `
    .adm { background: none; }
    .proof { display: block; max-width: 100%; max-height: 70vh; margin: 0 auto 12px; border-radius: 10px; }
  `,
})
export class ProofDialog implements OnInit, OnDestroy {
  private readonly orders = inject(AdminOrderService);

  readonly order = input.required<AdminOrder>();
  readonly closed = output<void>();

  protected readonly url = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const blob = await this.orders.proof(this.order()._id);
      this.url.set(URL.createObjectURL(blob));
    } catch {
      this.error.set('Could not load the screenshot.');
    }
  }

  ngOnDestroy(): void {
    const url = this.url();
    if (url) URL.revokeObjectURL(url);
  }
}
