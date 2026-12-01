import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, output, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { CartService } from '../cart/cart.service';
import { Dialog } from '../dialog/dialog';
import { CURRENCY_CODE } from '../shop-window/currency';
import { Fulfilment, UnavailableItem } from './order.model';
import { OrderService } from './order.service';
import { ShopSettingsService } from './shop-settings.service';
import { notBlank, phoneNumber } from './validators';

type ContactField = 'fullName' | 'contactNumber' | 'email';
type AddressField = 'line1' | 'line2' | 'city' | 'region' | 'postalCode';
type AnyField = ContactField | AddressField | 'deliveryNotes' | 'location' | 'meetupNotes' | 'acceptedTerms';

interface FieldConfig<T extends string> {
  name: T;
  label: string;
  type: string;
  autocomplete: string;
  required: boolean;
  hint?: string;
}

const CONTACT_FIELDS: FieldConfig<ContactField>[] = [
  { name: 'fullName', label: 'Full name', type: 'text', autocomplete: 'name', required: true },
  {
    name: 'contactNumber',
    label: 'Contact number',
    type: 'tel',
    autocomplete: 'tel',
    required: true,
    hint: 'We call or text this number about your order. You also need it to track your order.',
  },
  { name: 'email', label: 'Email (optional)', type: 'email', autocomplete: 'email', required: false },
];

// The autocomplete values let browsers fill these in.
const ADDRESS_FIELDS: FieldConfig<AddressField>[] = [
  { name: 'line1', label: 'Street address', type: 'text', autocomplete: 'address-line1', required: true },
  {
    name: 'line2',
    label: 'Apartment, unit or building (optional)',
    type: 'text',
    autocomplete: 'address-line2',
    required: false,
  },
  { name: 'city', label: 'City', type: 'text', autocomplete: 'address-level2', required: true },
  { name: 'region', label: 'Province or region (optional)', type: 'text', autocomplete: 'address-level1', required: false },
  { name: 'postalCode', label: 'Postal code', type: 'text', autocomplete: 'postal-code', required: true },
];

const MESSAGES: Record<AnyField, string> = {
  fullName: 'Enter your full name (up to 100 characters).',
  contactNumber: 'Enter a valid contact number with 7 to 15 digits.',
  email: 'Enter a valid email address.',
  line1: 'Enter your street address (up to 150 characters).',
  line2: 'This can be up to 150 characters.',
  city: 'Enter your city (up to 80 characters).',
  region: 'This can be up to 80 characters.',
  postalCode: 'Enter your postal code (up to 12 characters).',
  deliveryNotes: 'Notes can be up to 300 characters.',
  location: 'Choose where to meet.',
  meetupNotes: 'Notes can be up to 300 characters.',
  acceptedTerms: 'Please confirm that you understand all sales are final.',
};

@Component({
  selector: 'app-order-details-panel',
  imports: [ReactiveFormsModule, Dialog, CurrencyPipe],
  template: `
    <app-dialog title="Checkout" (closed)="closed.emit()">
      <section aria-labelledby="order-summary-title" class="summary">
        <h3 id="order-summary-title">Your order</h3>
        <ul>
          @for (line of cart.lines(); track line.id) {
            @if (line.product; as product) {
              <li>
                <span>{{ product.name }} · size {{ product.size }} · × {{ line.quantity }}</span>
                <span>{{ product.price * line.quantity | currency: currencyCode : 'symbol-narrow' }}</span>
              </li>
            }
          }
        </ul>
        <p class="total">Total: {{ cart.total() | currency: currencyCode : 'symbol-narrow' }}</p>
      </section>

      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <fieldset class="field">
          <legend>How do you want to get it?</legend>
          <label class="choice card" [class.on]="fulfilment() === 'delivery'">
            <input type="radio" formControlName="fulfilment" value="delivery" />
            <span>
              <b>Delivery</b>
              <span class="hint">Pay with the shop's {{ channel() }} QR right after ordering. We ship once it's checked.</span>
            </span>
          </label>
          <label class="choice card" [class.on]="fulfilment() === 'meetup'" [class.off]="!meetupAvailable()">
            <input type="radio" formControlName="fulfilment" value="meetup" [attr.disabled]="meetupAvailable() ? null : true" />
            <span>
              <b>Meet-up</b>
              <span class="hint">
                @if (meetupAvailable()) {
                  Pick a meet-up spot. You pay in cash when we meet.
                } @else {
                  Not available right now.
                }
              </span>
            </span>
          </label>
        </fieldset>

        <h3 class="group">Your details</h3>
        @for (field of contactFields; track field.name; let first = $first) {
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

        @if (fulfilment() === 'delivery') {
          <h3 class="group">Delivery address</h3>
          @for (field of addressFields; track field.name) {
            <div class="field">
              <label [for]="'order-' + field.name">{{ field.label }}</label>
              <input
                [id]="'order-' + field.name"
                [type]="field.type"
                [formControlName]="field.name"
                [attr.autocomplete]="field.autocomplete"
                [attr.aria-required]="field.required"
                [attr.aria-invalid]="showError(field.name)"
                [attr.aria-describedby]="showError(field.name) ? 'order-' + field.name + '-error' : null"
              />
              @if (showError(field.name)) {
                <p class="error" role="alert" [id]="'order-' + field.name + '-error'">{{ message(field.name) }}</p>
              }
            </div>
          }
          <div class="field">
            <label for="order-deliveryNotes">Delivery notes (optional)</label>
            <textarea id="order-deliveryNotes" rows="2" formControlName="deliveryNotes"></textarea>
            @if (showError('deliveryNotes')) {
              <p class="error" role="alert">{{ message('deliveryNotes') }}</p>
            }
          </div>
        } @else {
          <h3 class="group">Meet-up</h3>
          <div class="field">
            <label for="order-location">Meet-up location</label>
            <select
              id="order-location"
              formControlName="location"
              aria-required="true"
              [attr.aria-invalid]="showError('location')"
              [attr.aria-describedby]="showError('location') ? 'order-location-error' : null"
            >
              <option value="" disabled>Choose a place</option>
              @for (place of locations(); track place) {
                <option [value]="place">{{ place }}</option>
              }
            </select>
            @if (showError('location')) {
              <p class="error" role="alert" id="order-location-error">{{ message('location') }}</p>
            }
          </div>
          <div class="field">
            <label for="order-meetupNotes">Preferred day and time, or other notes (optional)</label>
            <textarea id="order-meetupNotes" rows="2" formControlName="meetupNotes"></textarea>
            @if (showError('meetupNotes')) {
              <p class="error" role="alert">{{ message('meetupNotes') }}</p>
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
          <button type="button" class="btn-ghost" (click)="dialog().close()">Back to cart</button>
          <button type="submit" class="btn-solid" [disabled]="saving()">
            {{ saving() ? 'Placing order…' : failed() ? 'Try again' : 'Place order' }}
          </button>
        </div>
      </form>
    </app-dialog>
  `,
  styles: `
    .summary {
      margin-bottom: 22px;
      padding: 14px 16px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: var(--paper);
    }
    h3 {
      margin: 0 0 8px;
      font-family: var(--mono);
      font-size: 0.66rem;
      font-weight: 400;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--muted);
    }
    h3.group { margin: 22px 0 12px; }
    .summary ul { margin: 0; padding: 0; list-style: none; }
    .summary li { display: flex; justify-content: space-between; gap: 1rem; padding: 4px 0; font-size: 0.9rem; }
    .total { display: flex; justify-content: flex-end; margin: 8px 0 0; font-family: var(--mono); color: var(--accent); }
    .field { margin-bottom: 16px; }
    label { display: block; margin-bottom: 6px; }
    legend { padding: 0 6px; }
    .choice { display: flex; align-items: flex-start; gap: 10px; }
    .choice input { margin-top: 3px; }
    .card { margin: 8px 0 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; cursor: pointer; }
    .card.on { border-color: #fff; }
    .card.off { opacity: 0.5; cursor: not-allowed; }
    .card b { display: block; margin-bottom: 2px; color: #fff; }
    .card .hint { display: block; font-size: 0.8rem; }
    input[type='text'], input[type='tel'], input[type='email'], select, textarea { width: 100%; }
    .hint { margin: 6px 0 0; font-size: 0.8rem; }
    .error { margin: 6px 0 0; font-size: 0.85rem; }
    .actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
  `,
})
export class OrderDetailsPanel {
  private readonly orders = inject(OrderService);
  private readonly router = inject(Router);
  private readonly shopSettings = inject(ShopSettingsService);
  protected readonly cart = inject(CartService);

  /** Emits after the popup has closed (Back to cart, Escape or after items were taken). */
  readonly closed = output<void>();

  /** Emits when the server says some items no longer have enough stock. */
  readonly itemsTaken = output<UnavailableItem[]>();

  protected readonly dialog = viewChild.required(Dialog);

  protected readonly currencyCode = CURRENCY_CODE;
  protected readonly contactFields = CONTACT_FIELDS;
  protected readonly addressFields = ADDRESS_FIELDS;

  protected readonly form = new FormGroup({
    fulfilment: new FormControl<Fulfilment>('delivery', { nonNullable: true }),
    fullName: new FormControl('', { nonNullable: true, validators: [notBlank, Validators.maxLength(100)] }),
    contactNumber: new FormControl('', { nonNullable: true, validators: [notBlank, phoneNumber] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(120)] }),
    line1: new FormControl('', { nonNullable: true, validators: [notBlank, Validators.maxLength(150)] }),
    line2: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(150)] }),
    city: new FormControl('', { nonNullable: true, validators: [notBlank, Validators.maxLength(80)] }),
    region: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(80)] }),
    postalCode: new FormControl('', { nonNullable: true, validators: [notBlank, Validators.maxLength(12)] }),
    deliveryNotes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
    location: new FormControl('', { nonNullable: true, validators: [notBlank] }),
    meetupNotes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
    acceptedTerms: new FormControl(false, { nonNullable: true, validators: [Validators.requiredTrue] }),
  });

  protected readonly fulfilment = toSignal(this.form.controls.fulfilment.valueChanges, {
    initialValue: this.form.controls.fulfilment.value,
  });

  protected readonly locations = computed(() => this.shopSettings.settings()?.meetupLocations ?? []);
  protected readonly meetupAvailable = computed(() => this.locations().length > 0);
  protected readonly channel = computed(() => this.shopSettings.settings()?.payment.channel || 'GCash');

  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly failed = signal(false);
  protected readonly problems = signal<string[]>([]);

  constructor() {
    void this.shopSettings.load();
  }

  /** The address only counts for delivery, the meet-up fields only for meet-up. */
  private sectionFields(): AnyField[] {
    return this.fulfilment() === 'delivery'
      ? ['line1', 'line2', 'city', 'region', 'postalCode', 'deliveryNotes']
      : ['location', 'meetupNotes'];
  }

  private fieldsInUse(): AnyField[] {
    return ['fullName', 'contactNumber', 'email', ...this.sectionFields(), 'acceptedTerms'];
  }

  protected showError(field: AnyField): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  /** Links a field to its hint and, when shown, its error message, for screen readers. */
  protected describedBy(field: ContactField, hint?: string): string | null {
    const ids: string[] = [];
    if (hint) ids.push(`order-${field}-hint`);
    if (this.showError(field)) ids.push(`order-${field}-error`);
    return ids.length > 0 ? ids.join(' ') : null;
  }

  protected message(field: AnyField): string {
    return MESSAGES[field];
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.problems.set([]);

    const invalid = this.fieldsInUse().filter((f) => this.form.controls[f].invalid);
    if (invalid.length > 0) {
      document.getElementById(`order-${invalid[0]}`)?.focus();
      return;
    }

    const items = this.cart.lines().map((line) => ({ id: line.id, quantity: line.quantity }));
    if (items.length === 0) {
      this.problems.set(['Your cart is empty.']);
      return;
    }

    const v = this.form.getRawValue();
    const fulfilment = v.fulfilment;
    const contactNumber = v.contactNumber.trim();
    this.saving.set(true);
    try {
      const placed = await this.orders.place({
        items,
        fulfilment,
        customer: { name: v.fullName.trim(), contactNumber, email: v.email.trim() },
        ...(fulfilment === 'delivery'
          ? {
              delivery: {
                line1: v.line1.trim(),
                line2: v.line2.trim(),
                city: v.city.trim(),
                region: v.region.trim(),
                postalCode: v.postalCode.trim(),
                notes: v.deliveryNotes.trim(),
              },
            }
          : { meetup: { location: v.location, notes: v.meetupNotes.trim() } }),
        acceptedTerms: v.acceptedTerms,
      });

      // Success: remember the order for the next page, empty the cart, show the confirmation.
      this.orders.rememberLastOrder({ reference: placed.reference, contactNumber });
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
        // Not enough stock any more. The cart page adjusts the cart and explains.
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
