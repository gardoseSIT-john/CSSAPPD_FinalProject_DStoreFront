import { Component, input, output } from '@angular/core';

/** A − [ 2 ] + control. The parent owns the number and gets (changed) with the new value. */
@Component({
  selector: 'app-quantity-picker',
  template: `
    <div class="qty" role="group" [attr.aria-label]="'Quantity of ' + label()">
      <button
        type="button"
        [attr.aria-label]="'One less ' + label()"
        [disabled]="disabled() || value() <= min()"
        (click)="changed.emit(value() - 1)"
      >
        &minus;
      </button>
      <input
        type="number"
        inputmode="numeric"
        [min]="min()"
        [max]="max()"
        [value]="value()"
        [disabled]="disabled()"
        [attr.aria-label]="'Quantity of ' + label()"
        (change)="typed($any($event.target))"
      />
      <button
        type="button"
        [attr.aria-label]="'One more ' + label()"
        [disabled]="disabled() || value() >= max()"
        (click)="changed.emit(value() + 1)"
      >
        +
      </button>
    </div>
  `,
  styles: `
    .qty {
      display: inline-flex;
      align-items: center;
      border: 1px solid var(--line-strong);
      border-radius: 999px;
      overflow: hidden;
    }
    button {
      width: 38px;
      height: 38px;
      border: 0;
      background: none;
      color: #fff;
      font-size: 1.1rem;
      cursor: pointer;
    }
    button:hover:not(:disabled) { background: rgba(255, 255, 255, 0.08); }
    button:disabled { opacity: 0.3; cursor: default; }
    input {
      width: 46px;
      padding: 8px 0;
      border: 0;
      border-radius: 0;
      background: none;
      font-family: var(--mono);
      text-align: center;
      -moz-appearance: textfield;
    }
    input::-webkit-inner-spin-button,
    input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
  `,
})
export class QuantityPicker {
  readonly value = input.required<number>();
  readonly max = input.required<number>();
  readonly min = input(1);
  readonly label = input('this item');
  readonly disabled = input(false);

  readonly changed = output<number>();

  /** A typed number is kept between min and max. */
  protected typed(el: HTMLInputElement): void {
    const raw = Math.floor(Number(el.value));
    const next = Number.isFinite(raw) ? Math.min(Math.max(raw, this.min()), this.max()) : this.value();
    el.value = String(next);
    if (next !== this.value()) this.changed.emit(next);
  }
}
