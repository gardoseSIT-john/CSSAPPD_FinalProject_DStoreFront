import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { CartService } from '../cart/cart.service';
import { Dialog } from '../dialog/dialog';
import { CURRENCY_CODE } from '../shop-window/currency';
import { UnavailableItem } from './order.model';
import { OrderService } from './order.service';
import { PAYMENT_METHODS } from './payment-methods';
import { notBlank, phoneNumber } from './validators';

type TextField = 'fullName' | 'contactNumber' | 'email' | 'line1' | 'line2' | 'city' | 'region' | 'postalCode';
type AnyField = TextField | 'notes' | 'paymentReference' | 'acceptedTerms';

interface FieldConfig {
  name: TextField;
  label: string;
  type: string;
  autocomplete: string;
  required: boolean;
  hint?: string;
}

// The standard delivery fields. The autocomplete values let browsers fill them in.
const TEXT_FIELDS: FieldConfig[] = [
  { name: 'fullName', label: 'Full name', type: 'text', autocomplete: 'name', required: true },
  {
    name: 'contactNumber',
    label: 'Contact number',
    type: 'tel',
    autocomplete: 'tel',
    required: true,
    hint: 'We call or text this number about your delivery.',
  },
  { name: 'email', label: 'Email (optional)', type: 'email', autocomplete: 'email', required: false },
  { name: 'line1', label: 'Street address', type: 'text', autocomplete: 'address-line1', required: true },
  {
    name: 'line2',
    label: 'Apartment, unit or building (optional)',
    type: 'text',
    autocomplete: 'address-line2',
    required: false,
  },
  { name: 'city', label: 'City', type: 'text', autocomplete: 'address-level2', required: true },
  {
    name: 'region',
    label: 'Province or region (optional)',
    type: 'text',
    autocomplete: 'address-level1',
    required: false,
  },
  { name: 'postalCode', label: 'Postal code', type: 'text', autocomplete: 'postal-code', required: true },
];

@Component({
  selector: 'app-order-details-panel',
  imports: [ReactiveFormsModule, Dialog, CurrencyPipe],
  template: `
    <app-dialog title="Order details" (closed)="closed.emit()">
      <section aria-labelledby="order-summary-title" class="summary">
        <h3 id="order-summary-title">Your order</h3>
        <ul>
          @for (line of cart.lines(); track line.id) {
            @if (line.product; as product) {
              <li>
                <span>{{ product.name }} (size {{ product.size }})</span>
                <span>{{ product.price | currency: currencyCode : 'symbol-narrow' }}</span>
              </li>
            }
          }
        </ul>
        <p class="total">Total: {{ cart.total() | currency: currencyCode : 'symbol-narrow' }}</p>
      </section>

      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @for (field of textFields; track field.name; let first = $first) {
          <div class="field">
            <label [for]="'order-' + field.name">{{ field.label }}</label>
            <input
              [id]="'order-' + field.name"
              [type]="field.type"
              [formControlName]="field.name"
              [attr.autocomplete]="field.autocomplete"
              [attr.aria-required]="field.required"
              [attr.aria-invalid]="showError(field.name)"
              [attr.aria-describedby]="describedBy(field.name, field.hint)"
              [autofocus]="first"
            />
            @if (field.hint) {
              <p class="hint" [id]="'order-' + field.name + '-hint'">{{ field.hint }}</p>
            }
            @if (showError(field.name)) {
              <p class="error" role="alert" [id]="'order-' + field.name + '-error'">{{ message(field.name) }}</p>
            }
          </div>
        }

        <div class="field">
          <label for="order-notes">Delivery notes (optional)</label>
          <textarea
            id="order-notes"
            rows="3"
            formControlName="notes"
            [attr.aria-invalid]="showError('notes')"
            [attr.aria-describedby]="showError('notes') ? 'order-notes-error' : null"
          ></textarea>
          @if (showError('notes')) {
            <p class="error" role="alert" id="order-notes-error">{{ message('notes') }}</p>
          }
        </div>

        <fieldset class="field">
          <legend>Payment method</legend>
          @for (method of paymentMethods; track method.id) {
            <label class="choice">
              <input type="radio" formControlName="paymentMethod" [value]="method.id" />
              {{ method.label }}
            </label>
            <p class="hint">{{ method.hint }}</p>
          }
        </fieldset>

        @if (needsReference()) {
          <div class="field">
            <label for="order-paymentReference">Payment reference</label>
            <input
              id="order-paymentReference"
              type="text"
              formControlName="paymentReference"
              [attr.aria-required]="true"
              [attr.aria-invalid]="showError('paymentReference')"
              [attr.aria-describedby]="showError('paymentReference') ? 'order-paymentReference-error' : null"
            />
            @if (showError('paymentReference')) {
              <p class="error" role="alert" id="order-paymentReference-error">{{ message('paymentReference') }}</p>
            }
          </div>
        }

        <div class="field">
          <label class="choice">
            <input
              type="checkbox"
              formControlName="acceptedTerms"
              [attr.aria-invalid]="showError('acceptedTerms')"
              [attr.aria-describedby]="showError('acceptedTerms') ? 'order-acceptedTerms-error' : null"
            />
            I understand that all sales are final.
          </label>
          @if (showError('acceptedTerms')) {
            <p class="error" role="alert" id="order-acceptedTerms-error">{{ message('acceptedTerms') }}</p>
          }
        </div>

        @if (problems().length > 0) {
          <div class="error" role="alert">
            <p>Your order wasn't placed:</p>
            <ul>
              @for (problem of problems(); track problem) {
                <li>{{ problem }}</li>
              }
            </ul>
          </div>
        }

        <div class="actions">
          <button type="button" (click)="dialog().close()">Back to cart</button>
          <button type="submit" [disabled]="saving()">
            {{ saving() ? 'Placing order…' : failed() ? 'Try again' : 'Place order' }}
          </button>
        </div>
      </form>
    </app-dialog>
  `,
  styles: `
    .summary ul { margin: 0; padding: 0; list-style: none; }
    .summary li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.25rem 0; }
    .total { font-weight: 600; }
    .field { margin-bottom: 1rem; }
    label { display: block; margin-bottom: 0.25rem; }
    .choice { display: flex; align-items: center; gap: 0.5rem; }
    input[type='text'], input[type='tel'], input[type='email'], textarea { width: 100%; box-sizing: border-box; }
    .hint { margin: 0.25rem 0 0; font-size: 0.875rem; color: #595959; }
    .error { color: #b00020; margin: 0.25rem 0 0; }
    .actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
  `,
})
export class OrderDetailsPanel {
  private readonly orders = inject(OrderService);
  private readonly router = inject(Router);
  protected readonly cart = inject(CartService);

  /** Emits after the popup has closed (Back to cart, Escape or after items were taken). */
  readonly closed = output<void>();

  /** Emits when the server says some items were just taken by someone else. */
  readonly itemsTaken = output<UnavailableItem[]>();

  protected readonly dialog = viewChild.required(Dialog);

  protected readonly currencyCode = CURRENCY_CODE;
  protected readonly textFields = TEXT_FIELDS;
  protected readonly paymentMethods = PAYMENT_METHODS;

  protected readonly form = new FormGroup({
    fullName: new FormControl('', { nonNullable: true, validators: [notBlank, Validators.maxLength(100)] }),
    contactNumber: new FormControl('', { nonNullable: true, validators: [notBlank, phoneNumber] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(120)] }),
    line1: new FormControl('', { nonNullable: true, validators: [notBlank, Validators.maxLength(150)] }),
    line2: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(150)] }),
    city: new FormControl('', { nonNullable: true, validators: [notBlank, Validators.maxLength(80)] }),
    region: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(80)] }),
    postalCode: new FormControl('', { nonNullable: true, validators: [notBlank, Validators.maxLength(12)] }),
    notes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
    paymentMethod: new FormControl(PAYMENT_METHODS[0].id, { nonNullable: true, validators: [Validators.required] }),
    paymentReference: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(60)] }),
    acceptedTerms: new FormControl(false, { nonNullable: true, validators: [Validators.requiredTrue] }),
  });

  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly failed = signal(false);
  protected readonly problems = signal<string[]>([]);
  protected readonly needsReference = signal(false);

  constructor() {
    // Some payment methods (transfers, e-wallets) need a reference number. Cash on delivery doesn't.
    this.applyPaymentRules(this.form.controls.paymentMethod.value);
    this.form.controls.paymentMethod.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => this.applyPaymentRules(id));
  }

  private applyPaymentRules(methodId: string): void {
    const needs = PAYMENT_METHODS.find((m) => m.id === methodId)?.requiresReference ?? false;
    const reference = this.form.controls.paymentReference;
    reference.setValidators(needs ? [notBlank, Validators.maxLength(60)] : [Validators.maxLength(60)]);
    reference.updateValueAndValidity();
    this.needsReference.set(needs);
  }

  protected showError(field: AnyField): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  /** Links a field to its hint and, when shown, its error message, for screen readers. */
  protected describedBy(field: TextField, hint?: string): string | null {
    const ids: string[] = [];
    if (hint) ids.push(`order-${field}-hint`);
    if (this.showError(field)) ids.push(`order-${field}-error`);
    return ids.length > 0 ? ids.join(' ') : null;
  }

  protected message(field: AnyField): string {
    switch (field) {
      case 'fullName':
        return 'Enter your full name (up to 100 characters).';
      case 'contactNumber':
        return 'Enter a valid contact number with 7 to 15 digits.';
      case 'email':
        return 'Enter a valid email address.';
      case 'line1':
        return 'Enter your street address (up to 150 characters).';
      case 'line2':
        return 'This can be up to 150 characters.';
      case 'city':
        return 'Enter your city (up to 80 characters).';
      case 'region':
        return 'This can be up to 80 characters.';
      case 'postalCode':
        return 'Enter your postal code (up to 12 characters).';
      case 'notes':
        return 'Notes can be up to 300 characters.';
      case 'paymentReference':
        return 'Enter the payment reference.';
      case 'acceptedTerms':
        return 'Please confirm that you understand all sales are final.';
    }
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.problems.set([]);

    if (this.form.invalid) {
      return;
    }

    const items = this.cart.lines().map((line) => line.id);
    if (items.length === 0) {
      this.problems.set(['Your cart is empty.']);
      return;
    }

    const value = this.form.getRawValue();
    this.saving.set(true);
    try {
      const placed = await this.orders.place({
        items,
        customer: {
          name: value.fullName.trim(),
          contactNumber: value.contactNumber.trim(),
          email: value.email.trim(),
        },
        delivery: {
          line1: value.line1.trim(),
          line2: value.line2.trim(),
          city: value.city.trim(),
          region: value.region.trim(),
          postalCode: value.postalCode.trim(),
          notes: value.notes.trim(),
        },
        paymentMethod: value.paymentMethod,
        paymentReference: value.paymentReference.trim(),
        acceptedTerms: value.acceptedTerms,
      });

      // Success: empty the cart and show the confirmation page.
      this.cart.clear();
      await this.router.navigate(['/order-confirmation', placed.reference]);
    } catch (err) {
      this.failed.set(true);
      this.handleError(err);
    } finally {
      this.saving.set(false);
    }
  }

  private handleError(err: unknown): void {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 409 && Array.isArray(err.error?.unavailable)) {
        // Someone else got an item first. The cart page removes it and explains.
        this.itemsTaken.emit(err.error.unavailable as UnavailableItem[]);
        this.dialog().close();
        return;
      }
      if (err.status === 400 && Array.isArray(err.error?.errors)) {
        this.problems.set(err.error.errors as string[]);
        return;
      }
      if (err.status === 429 && typeof err.error?.message === 'string') {
        this.problems.set([err.error.message]);
        return;
      }
      if (err.status === 0) {
        this.problems.set(["Can't reach the server. Your cart was kept. Try again."]);
        return;
      }
    }
    this.problems.set(['Something went wrong. Your cart was kept. Try again.']);
  }
}
