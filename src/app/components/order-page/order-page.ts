import { afterNextRender, Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Product } from '../product.model';
import { OrderService } from '../order.service';

@Component({
  selector: 'app-order-page',
  imports: [ReactiveFormsModule, CurrencyPipe],
  templateUrl: './order-page.html',
  styleUrl: './order-page.css',
})
export class OrderPage {
  readonly product = input.required<Product>();
  readonly closed = output<void>();

  private readonly orders = inject(OrderService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  protected readonly submitting = signal(false);
  protected readonly placed = signal(false);
  protected readonly error = signal('');

  protected readonly form = this.fb.group({
    size: [''],
    quantity: [1, [Validators.required, Validators.min(1)]],
    customerName: ['', Validators.required],
    contact: [''],
    dropOff: ['', Validators.required],
  });

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected close() {
    this.dialog().nativeElement.close();
  }

  /** whole number between 1 and what's in stock */
  protected quantityOk() {
    const q = Number(this.form.controls.quantity.value);
    return Number.isInteger(q) && q >= 1 && q <= this.product().stock;
  }

  protected submit() {
    this.form.markAllAsTouched();
    const v = this.form.getRawValue();
    const needsSize = this.product().size.length > 0;
    if (this.form.invalid || !this.quantityOk() || (needsSize && !v.size)) return;

    this.submitting.set(true);
    this.error.set('');
    this.orders.create({ ...v, quantity: Number(v.quantity), product: this.product()._id }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.placed.set(true);
      },
      error: (e) => {
        this.submitting.set(false);
        this.error.set(
          e.error?.error === 'Not enough stock'
            ? 'Sorry, there isn’t enough stock left for that amount.'
            : 'Could not place the order. Please try again.',
        );
      },
    });
  }
}