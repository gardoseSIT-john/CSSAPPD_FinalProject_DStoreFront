import { Component, input, output, viewChild } from '@angular/core';

import { Dialog } from './dialog';

/**
 * A small "Are you sure?" popup built on the shared dialog.
 * The parent does the work when (confirmed) fires, then removes this component.
 * (cancelled) fires when the popup is closed any other way (the cancel button or Escape).
 *
 *   @if (target(); as t) {
 *     <app-confirm-dialog title="Remove item?" message="..." confirmLabel="Remove"
 *       [busy]="working()" [error]="problem()" (confirmed)="go(t)" (cancelled)="target.set(null)" />
 *   }
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [Dialog],
  template: `
    <app-dialog [title]="title()" [showClose]="false" (closed)="cancelled.emit()">
      <p>{{ message() }}</p>

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }

      <div class="actions">
        <!-- The safe button gets the first focus, so Enter can't confirm by accident. -->
        <button type="button" class="btn-ghost" autofocus (click)="dialog().close()">{{ cancelLabel() }}</button>
        <button type="button" class="btn-solid" [disabled]="busy()" (click)="confirmed.emit()">
          {{ busy() ? 'Working…' : confirmLabel() }}
        </button>
      </div>
    </app-dialog>
  `,
  styles: `
    p { color: var(--text); line-height: 1.6; }
    .actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
  `,
})
export class ConfirmDialog {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirm');
  readonly cancelLabel = input('Cancel');
  readonly busy = input(false);
  readonly error = input<string | null>(null);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  protected readonly dialog = viewChild.required(Dialog);
}
