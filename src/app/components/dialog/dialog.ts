import { afterNextRender, Component, ElementRef, input, OnDestroy, output, viewChild } from '@angular/core';

/**
 * Reusable popup built on the native <dialog> element.
 * showModal() gives us, for free: focus kept inside, Escape to close,
 * a page behind that can't be clicked, and focus returned to the opener on close.
 *
 * Usage: render it with @if, and listen for (closed):
 *   @if (open()) { <app-dialog title="Add product" (closed)="open.set(false)">...</app-dialog> }
 */
@Component({
  selector: 'app-dialog',
  template: `
    <dialog #dlg [class.wide]="wide()" [attr.aria-labelledby]="titleId" (close)="onNativeClose()">
      <header>
        <h2 [id]="titleId">{{ title() }}</h2>
        @if (showClose()) {
          <button type="button" aria-label="Close dialog" (click)="close()">&times;</button>
        }
      </header>
      <ng-content />
    </dialog>
  `,
  styles: `
    dialog {
      width: calc(100% - 2rem);
      max-width: 36rem;
      max-height: 90vh;
      padding: 22px 26px 26px;
    }
    dialog.wide { max-width: 48rem; }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 18px;
      padding-bottom: 14px;
      border-bottom: 1px solid var(--line);
    }
    h2 {
      margin: 0;
      font-family: var(--display);
      font-size: 1.6rem;
      font-weight: 400;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }
    header button {
      width: 36px;
      height: 36px;
      border: 1px solid var(--line);
      border-radius: 50%;
      background: none;
      color: #fff;
      font-size: 1.2rem;
      cursor: pointer;
    }
    header button:hover { border-color: #fff; }
  `,
})
export class Dialog implements OnDestroy {
  private static nextId = 0;
  protected readonly titleId = `dialog-title-${Dialog.nextId++}`;

  readonly title = input.required<string>();

  /** A wider popup, for long forms. */
  readonly wide = input(false);

  /** Set to false to hide the X button, for popups that already have a Cancel button. */
  readonly showClose = input(true);

  /** Emits when the dialog has closed (X button, Escape, Cancel or close()). */
  readonly closed = output<void>();

  private readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');
  private destroyed = false;

  constructor() {
    afterNextRender(() => this.dlg()?.nativeElement.showModal());
  }

  /** Closes the dialog. The parent's (closed) handler then removes it. */
  close(): void {
    this.dlg()?.nativeElement.close();
  }

  protected onNativeClose(): void {
    if (!this.destroyed) {
      this.closed.emit();
    }
  }

  ngOnDestroy(): void {
    // If the parent removes us while still open, close first so focus returns to the opener.
    this.destroyed = true;
    const el = this.dlg()?.nativeElement;
    if (el?.open) {
      el.close();
    }
  }
}
