import { Component, output, signal, viewChild } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';

import { Dialog } from '../dialog/dialog';
import { ImageUploader } from './image-uploader';
import { PRODUCT_TAGS } from './product-tags';

const notBlank: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  String(control.value ?? '').trim() ? null : { required: true };

type TextField = 'name' | 'description' | 'size' | 'price';

@Component({
  selector: 'app-product-panel',
  imports: [ReactiveFormsModule, Dialog, ImageUploader],
  template: `
    <app-dialog title="Add product" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <div class="field">
          <label for="product-name">Name</label>
          <input
            id="product-name"
            type="text"
            formControlName="name"
            autofocus
            [attr.aria-invalid]="showError('name')"
            [attr.aria-describedby]="showError('name') ? 'product-name-error' : null"
          />
          @if (showError('name')) {
            <p id="product-name-error" class="error" role="alert">Enter a name (up to 100 characters).</p>
          }
        </div>

        <div class="field">
          <label for="product-description">Description</label>
          <textarea
            id="product-description"
            rows="4"
            formControlName="description"
            [attr.aria-invalid]="showError('description')"
            [attr.aria-describedby]="showError('description') ? 'product-description-error' : null"
          ></textarea>
          @if (showError('description')) {
            <p id="product-description-error" class="error" role="alert">
              The description can be up to 1000 characters.
            </p>
          }
        </div>

        <div class="field">
          <label for="product-size">Size</label>
          <input
            id="product-size"
            type="text"
            formControlName="size"
            [attr.aria-invalid]="showError('size')"
            [attr.aria-describedby]="showError('size') ? 'product-size-error' : null"
          />
          @if (showError('size')) {
            <p id="product-size-error" class="error" role="alert">Enter a size (up to 30 characters).</p>
          }
        </div>

        <div class="field">
          <label for="product-price">Price</label>
          <input
            id="product-price"
            type="number"
            step="0.01"
            min="0"
            formControlName="price"
            [attr.aria-invalid]="showError('price')"
            [attr.aria-describedby]="showError('price') ? 'product-price-error' : null"
          />
          @if (showError('price')) {
            <p id="product-price-error" class="error" role="alert">Enter a price above 0.</p>
          }
        </div>

        <fieldset class="field">
          <legend>Tags</legend>
          @for (tag of tags; track tag) {
            <label class="tag">
              <input type="checkbox" [checked]="selectedTags().includes(tag)" (change)="toggleTag(tag)" />
              {{ tag }}
            </label>
          }
        </fieldset>

        <div class="field">
          <app-image-uploader [(urls)]="images" [(busy)]="uploading" />
          @if (submitted() && images().length === 0) {
            <p class="error" role="alert">Add at least one image.</p>
          }
        </div>

        <p role="status">{{ readyMessage() }}</p>

        <div class="actions">
          <button type="button" (click)="dialog().close()">Cancel</button>
          <button type="submit" [disabled]="uploading()">Save product</button>
        </div>
      </form>
    </app-dialog>
  `,
  styles: `
    .field { margin-bottom: 1rem; }
    label { display: block; margin-bottom: 0.25rem; }
    input[type='text'], input[type='number'], textarea { width: 100%; box-sizing: border-box; }
    .tag { display: inline-block; margin-right: 1rem; }
    .tag input { margin-right: 0.25rem; }
    .error { color: #b00020; margin: 0.25rem 0 0; }
    .actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
  `,
})
export class ProductPanel {
  /** Emits after the popup has closed (X, Escape or Cancel). */
  readonly closed = output<void>();

  protected readonly dialog = viewChild.required(Dialog);

  protected readonly tags = PRODUCT_TAGS;

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(100)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(1000)],
    }),
    size: new FormControl('', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(30)],
    }),
    price: new FormControl<number | null>(null, {
      validators: [Validators.required, Validators.min(0.01)],
    }),
  });

  protected readonly images = signal<string[]>([]);
  protected readonly uploading = signal(false);
  protected readonly selectedTags = signal<string[]>([]);
  protected readonly submitted = signal(false);
  protected readonly readyMessage = signal('');

  protected showError(field: TextField): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  protected toggleTag(tag: string): void {
    this.selectedTags.update((current) =>
      current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag],
    );
  }

  protected submit(): void {
    this.submitted.set(true);

    if (this.form.invalid || this.images().length === 0) {
      this.readyMessage.set('');
      return;
    }

    const value = this.form.getRawValue();
    const payload = {
      name: value.name.trim(),
      description: value.description.trim(),
      size: value.size.trim(),
      price: value.price,
      tags: this.selectedTags(),
      images: this.images(),
    };

    // Temporary: Feature 4 sends this to the API.
    console.log('Product ready to save (temporary):', payload);
    this.readyMessage.set('Form is valid and ready to save. Saving arrives in Feature 4.');
  }
}
