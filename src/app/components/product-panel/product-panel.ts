import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';

import { AdminProductService } from '../admin-products/admin-product.service';
import { Dialog } from '../dialog/dialog';
import { Product } from '../shop-window/product.model';
import { ImageUploader } from './image-uploader';
import { PRODUCT_TAGS } from './product-tags';

const notBlank: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  String(control.value ?? '').trim() ? null : { required: true };

const wholeNumber: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  control.value === null || Number.isInteger(control.value) ? null : { whole: true };

type Field = 'name' | 'description' | 'size' | 'price' | 'stock';

/** The Add / Edit product popup, laid out like the Kenz product form. */
@Component({
  selector: 'app-product-panel',
  imports: [ReactiveFormsModule, Dialog, ImageUploader],
  template: `
    <app-dialog [title]="product() ? 'Edit product' : 'Add product'" [wide]="true" (closed)="closed.emit()">
      <form class="adm form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <section class="block">
          <h3>Basic information</h3>
          <div class="field">
            <app-image-uploader [(urls)]="images" [(busy)]="uploading" />
            @if (submitted() && images().length === 0) {
              <p class="adm-error" role="alert">Add at least one image.</p>
            }
          </div>

          <div class="field">
            <label class="adm-label req" for="product-name">Product name</label>
            <input
              id="product-name"
              class="adm-input"
              type="text"
              formControlName="name"
              maxlength="100"
              placeholder="Ex. Oversized Denim Jacket"
              autofocus
              [attr.aria-invalid]="showError('name')"
              [attr.aria-describedby]="showError('name') ? 'product-name-error' : null"
            />
            @if (showError('name')) {
              <p id="product-name-error" class="adm-error" role="alert">Enter a name (up to 100 characters).</p>
            }
          </div>

          <fieldset class="field tags">
            <legend class="adm-label">Category tags</legend>
            @for (tag of tags; track tag) {
              <label class="tag" [class.on]="selectedTags().includes(tag)">
                <input type="checkbox" [checked]="selectedTags().includes(tag)" (change)="toggleTag(tag)" />
                {{ tag }}
              </label>
            }
            <p class="adm-hint">Customers filter the shop by these.</p>
          </fieldset>
        </section>

        <section class="block">
          <h3>Product details</h3>
          <div class="field">
            <label class="adm-label" for="product-description">Description</label>
            <textarea
              id="product-description"
              class="adm-input"
              rows="4"
              formControlName="description"
              placeholder="Material, fit, condition, how to wash it…"
              [attr.aria-invalid]="showError('description')"
              [attr.aria-describedby]="showError('description') ? 'product-description-error' : null"
            ></textarea>
            @if (showError('description')) {
              <p id="product-description-error" class="adm-error" role="alert">Up to 1000 characters.</p>
            }
          </div>

          <div class="field">
            <label class="adm-label req" for="product-size">Size</label>
            <input
              id="product-size"
              class="adm-input"
              type="text"
              formControlName="size"
              placeholder="Ex. M"
              aria-describedby="product-size-hint"
              [attr.aria-invalid]="showError('size')"
            />
            <p id="product-size-hint" class="adm-hint">One size per product. Another size of the same design is its own product.</p>
            @if (showError('size')) {
              <p class="adm-error" role="alert">Enter a size (up to 30 characters).</p>
            }
          </div>
        </section>

        <section class="block">
          <h3>Price &amp; stock</h3>
          <div class="two">
            <div class="field">
              <label class="adm-label req" for="product-price">Price (₱)</label>
              <input
                id="product-price"
                class="adm-input"
                type="number"
                step="0.01"
                min="0.01"
                formControlName="price"
                [attr.aria-invalid]="showError('price')"
                [attr.aria-describedby]="showError('price') ? 'product-price-error' : null"
              />
              @if (showError('price')) {
                <p id="product-price-error" class="adm-error" role="alert">Enter a price above 0.</p>
              }
            </div>
            <div class="field">
              <label class="adm-label req" for="product-stock">Stock (pieces you have)</label>
              <input
                id="product-stock"
                class="adm-input"
                type="number"
                step="1"
                min="0"
                formControlName="stock"
                aria-describedby="product-stock-hint"
                [attr.aria-invalid]="showError('stock')"
              />
              <p id="product-stock-hint" class="adm-hint">At 0 the product shows as Sold out.</p>
              @if (showError('stock')) {
                <p class="adm-error" role="alert">Enter a whole number from 0 to 9999.</p>
              }
            </div>
          </div>
        </section>

        @if (saveErrors().length > 0) {
          <div class="adm-alert is-error" role="alert">
            <p>The product wasn't saved:</p>
            <ul>
              @for (message of saveErrors(); track message) {
                <li>{{ message }}</li>
              }
            </ul>
          </div>
        }

        <div class="actions">
          <button type="button" class="adm-btn" (click)="dialog().close()">Cancel</button>
          <button type="submit" class="adm-btn adm-btn-primary" [disabled]="uploading() || saving()">
            {{ saving() ? 'Saving…' : product() ? 'Save changes' : 'Add product' }}
          </button>
        </div>
      </form>
    </app-dialog>
  `,
  styles: `
    .form { background: none; }
    .block { padding: 18px 0; border-bottom: 1px solid var(--a-line); }
    .block:first-child { padding-top: 0; }
    h3 {
      margin: 0 0 14px;
      font-family: var(--display);
      font-size: 1.2rem;
      font-weight: 400;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }
    .field + .field { margin-top: 18px; }
    fieldset { padding: 0; border: 0; }
    .tags { display: flex; flex-wrap: wrap; gap: 8px; }
    .tags .adm-hint { flex-basis: 100%; }
    .tag {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border: 1px solid var(--a-line);
      border-radius: 999px;
      color: var(--a-muted);
      font-family: var(--mono);
      font-size: 0.7rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      cursor: pointer;
    }
    .tag.on { border-color: #fff; color: #fff; }
    .tag:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
    .tag input { position: absolute; opacity: 0; width: 1px; height: 1px; }
    .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .two .field + .field { margin-top: 0; }
    .adm-alert ul { margin: 6px 0 0; padding-left: 18px; }
    .adm-alert p { margin: 0; }
    .actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
    @media (max-width: 520px) { .two { grid-template-columns: 1fr; } .two .field + .field { margin-top: 18px; } }
  `,
})
export class ProductPanel implements OnInit {
  private readonly products = inject(AdminProductService);

  /** Leave empty to add a new product. Pass a product to edit it. */
  readonly product = input<Product | null>(null);

  /** Emits the saved product, just before the popup closes. */
  readonly saved = output<Product>();

  /** Emits after the popup has closed (saved, X, Escape or Cancel). */
  readonly closed = output<void>();

  protected readonly dialog = viewChild.required(Dialog);

  protected readonly tags = PRODUCT_TAGS;

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [notBlank, Validators.maxLength(100)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    size: new FormControl('', { nonNullable: true, validators: [notBlank, Validators.maxLength(30)] }),
    price: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(0.01)] }),
    stock: new FormControl<number | null>(1, {
      validators: [Validators.required, Validators.min(0), Validators.max(9999), wholeNumber],
    }),
  });

  protected readonly images = signal<string[]>([]);
  protected readonly uploading = signal(false);
  protected readonly selectedTags = signal<string[]>([]);
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveErrors = signal<string[]>([]);

  /** The stock shown when the form opened. The server only saves a new stock if it's still this. */
  private openedStock = 0;

  ngOnInit(): void {
    // Edit mode: fill the form with the product's current values.
    const existing = this.product();
    if (existing) {
      this.form.patchValue({
        name: existing.name,
        description: existing.description,
        size: existing.size,
        price: existing.price,
        stock: existing.stock,
      });
      this.openedStock = existing.stock;
      this.images.set([...existing.images]);
      this.selectedTags.set(existing.tags.filter((t) => (PRODUCT_TAGS as readonly string[]).includes(t)));
    }
  }

  protected showError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  protected toggleTag(tag: string): void {
    this.selectedTags.update((current) =>
      current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag],
    );
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.saveErrors.set([]);

    const value = this.form.getRawValue();
    if (this.form.invalid || value.price === null || value.stock === null || this.images().length === 0) {
      return;
    }

    const payload = {
      name: value.name.trim(),
      description: value.description.trim(),
      size: value.size.trim(),
      price: value.price,
      stock: value.stock,
      tags: this.selectedTags(),
      images: this.images(),
    };

    this.saving.set(true);
    try {
      const existing = this.product();
      const result = existing
        ? await this.products.update(existing._id, payload, this.openedStock)
        : await this.products.add(payload);
      this.saved.emit(result);
      // Closing returns focus to the button that opened the popup.
      this.dialog().close();
    } catch (err) {
      this.saveErrors.set(this.messagesFor(err));
    } finally {
      this.saving.set(false);
    }
  }

  private messagesFor(err: unknown): string[] {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 400 && Array.isArray(err.error?.errors)) return err.error.errors as string[];
      if (err.status === 409 && typeof err.error?.message === 'string') {
        // An order changed the stock while the form was open: show the new number and let the admin decide.
        if (typeof err.error.stock === 'number') {
          this.openedStock = err.error.stock;
          this.form.controls.stock.setValue(err.error.stock);
        }
        return [err.error.message + ' The stock box now shows the current number.'];
      }
      if (err.status === 401) return ['Your session expired. Log in again.'];
      if (err.status === 404) return ['This product no longer exists. Close the form and check the list.'];
      if (err.status === 0) return ["Can't reach the server. Nothing was saved."];
    }
    return ['Something went wrong. Nothing was saved.'];
  }
}
