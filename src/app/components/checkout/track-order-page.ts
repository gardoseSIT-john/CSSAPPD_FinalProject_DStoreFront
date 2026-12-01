import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';

import { TrackedOrder } from './order.model';
import { OrderKey, OrderService } from './order.service';
import { OrderView } from './order-view';
import { PaymentStep } from './payment-step';
import { notBlank, phoneNumber } from './validators';

@Component({
  selector: 'app-track-order-page',
  imports: [ReactiveFormsModule, OrderView, PaymentStep],
  template: `
    <main class="wrap track">
      <p class="kicker">Your orders</p>
      <h1 class="page-title">Track order</h1>

      <form class="lookup" [formGroup]="form" (ngSubmit)="find()" novalidate>
        <div class="field">
          <label for="track-ref">Order reference</label>
          <input
            id="track-ref"
            type="text"
            formControlName="reference"
            placeholder="PIT-XXXXXX"
            autocomplete="off"
            [attr.aria-invalid]="showError('reference')"
            [attr.aria-describedby]="showError('reference') ? 'track-ref-error' : null"
          />
          @if (showError('reference')) {
            <p class="error" id="track-ref-error" role="alert">Enter the reference from your confirmation, like PIT-K7M2QX.</p>
          }
        </div>
        <div class="field">
          <label for="track-phone">Contact number used for the order</label>
          <input
            id="track-phone"
            type="tel"
            formControlName="contactNumber"
            autocomplete="tel"
            [attr.aria-invalid]="showError('contactNumber')"
            [attr.aria-describedby]="showError('contactNumber') ? 'track-phone-error' : null"
          />
          @if (showError('contactNumber')) {
            <p class="error" id="track-phone-error" role="alert">Enter the contact number you ordered with.</p>
          }
        </div>
        <button type="submit" class="btn-solid" [disabled]="loading()">{{ loading() ? 'Looking…' : 'Find my order' }}</button>
      </form>

      @if (error()) {
        <p class="error banner" role="alert">{{ error() }}</p>
      }

      <div aria-live="polite">
        @if (order(); as o) {
          @if (key(); as k) {
            <app-payment-step [order]="o" [orderKey]="k" (updated)="order.set($event)" />
          }
          <app-order-view [order]="o" />
          <p class="refresh"><button type="button" class="btn-ghost" (click)="find()">Refresh</button></p>
        }
      </div>
    </main>
  `,
  styles: `
    .track { max-width: 820px; padding-top: 56px; padding-bottom: 110px; }
    .lookup {
      display: grid;
      grid-template-columns: 1fr 1fr auto;
      gap: 14px;
      align-items: end;
      margin-bottom: 30px;
      padding: 20px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--panel);
    }
    .field label { display: block; margin-bottom: 6px; }
    .field input { width: 100%; }
    .lookup button { padding: 13px 22px; }
    .error { margin: 6px 0 0; font-size: 0.85rem; }
    .banner { margin: 0 0 24px; }
    .refresh { margin-top: 20px; }
    @media (max-width: 680px) { .lookup { grid-template-columns: 1fr; } }
  `,
})
export class TrackOrderPage implements OnInit {
  private readonly orders = inject(OrderService);

  /** /track?ref=PIT-XXXXXX fills in the reference. */
  readonly ref = input<string>();

  protected readonly form = new FormGroup({
    reference: new FormControl('', { nonNullable: true, validators: [notBlank] }),
    contactNumber: new FormControl('', { nonNullable: true, validators: [notBlank, phoneNumber] }),
  });

  protected readonly submitted = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly order = signal<TrackedOrder | null>(null);
  protected readonly key = signal<OrderKey | null>(null);

  ngOnInit(): void {
    const ref = this.ref();
    if (ref) {
      this.form.controls.reference.setValue(ref);
      // The tab that placed the order already knows the contact number.
      const saved = this.orders.lastOrder(ref);
      if (saved) {
        this.form.controls.contactNumber.setValue(saved.contactNumber);
        void this.find();
      }
    }
  }

  protected showError(field: 'reference' | 'contactNumber'): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  protected async find(): Promise<void> {
    this.submitted.set(true);
    this.error.set(null);
    if (this.form.invalid) return;

    const key: OrderKey = {
      reference: this.form.controls.reference.value.trim().toUpperCase(),
      contactNumber: this.form.controls.contactNumber.value.trim(),
    };
    this.loading.set(true);
    try {
      this.order.set(await this.orders.track(key));
      this.key.set(key);
    } catch (err) {
      this.order.set(null);
      this.key.set(null);
      if (err instanceof HttpErrorResponse && (err.status === 404 || err.status === 429)) {
        this.error.set(err.error?.message ?? 'No order matches that reference and contact number.');
      } else if (err instanceof HttpErrorResponse && err.status === 0) {
        this.error.set("Can't reach the server. Try again.");
      } else {
        this.error.set('Something went wrong. Try again.');
      }
    } finally {
      this.loading.set(false);
    }
  }
}
