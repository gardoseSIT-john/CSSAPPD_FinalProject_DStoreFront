import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import { AuthService } from '../admin-access/auth.service';
import { ConfirmDialog } from '../dialog/confirm-dialog';
import { ProductPanel } from '../product-panel/product-panel';
import { PRODUCT_TAGS } from '../product-panel/product-tags';
import { Product } from './product.model';
import { ProductCell } from './product-cell';
import { ProductService } from './product.service';

@Component({
  selector: 'app-main-page',
  imports: [ProductCell, ProductPanel, ConfirmDialog],
  template: `
    <main>
      <h1 #pageHeading tabindex="-1">Shop</h1>

      @if (auth.isLoggedIn()) {
        <section aria-label="Admin controls">
          <button type="button" (click)="panelOpen.set(true)">Add product</button>
        </section>
      }

      <!-- Announces the result of an admin action to screen readers. -->
      <p role="status">{{ notice() }}</p>
      @if (actionError()) {
        <p role="alert" class="error">{{ actionError() }}</p>
      }

      <div class="chips" role="group" aria-label="Filter by tag">
        <button type="button" [attr.aria-pressed]="!tag()" (click)="setTag(null)">All</button>
        @for (t of tags; track t) {
          <button type="button" [attr.aria-pressed]="tag() === t" (click)="setTag(t)">{{ t }}</button>
        }
      </div>

      @if (shop.error()) {
        <p role="alert">{{ shop.error() }}</p>
        <button type="button" (click)="shop.load()">Retry</button>
      } @else if (!shop.loaded()) {
        <p role="status">Loading…</p>
      } @else if (shop.products().length === 0) {
        <p>Nothing here yet.</p>
      } @else if (visibleProducts().length === 0) {
        <p>No items with this tag.</p>
      } @else {
        <ul class="grid">
          @for (product of visibleProducts(); track product._id) {
            <li>
              <app-product-cell
                [product]="product"
                [admin]="auth.isLoggedIn()"
                (edit)="editing.set($event)"
                (toggleActive)="toggleActive($event)"
                (remove)="askRemove($event)"
              />
            </li>
          }
        </ul>
      }

      @if (auth.isLoggedIn()) {
        @if (panelOpen()) {
          <app-product-panel (closed)="panelOpen.set(false)" />
        }
        @if (editing(); as product) {
          <app-product-panel [product]="product" (closed)="editing.set(null)" />
        }
        @if (removeTarget(); as target) {
          <app-confirm-dialog
            title="Remove this item?"
            [message]="'Remove ' + target.name + ' from the shop? Customers will no longer see it.'"
            confirmLabel="Remove"
            [busy]="removing()"
            [error]="removeError()"
            (confirmed)="confirmRemove(target)"
            (cancelled)="removeTarget.set(null)"
          />
        }
      }
    </main>
  `,
  styles: `
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 1rem 0;
    }
    .chips button {
      padding: 0.35rem 0.9rem;
      border: 1px solid #444;
      border-radius: 999px;
      background: #fff;
      color: #111;
      cursor: pointer;
    }
    .chips button[aria-pressed='true'] {
      background: #1f3864;
      border-color: #1f3864;
      color: #fff;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 1rem;
      margin: 1rem 0;
      padding: 0;
      list-style: none;
    }
    .error { color: #b00020; }
  `,
})
export class MainPage {
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly shop = inject(ProductService);

  /** The chosen tag, filled from /?tag=... thanks to withComponentInputBinding(). */
  readonly tag = input<string>();

  /** The navbar's Add product link opens /?add=1. The page opens the form, then clears it. */
  readonly add = input<string>();

  protected readonly tags = PRODUCT_TAGS;

  /** The items to show: everything, or only those with the chosen tag. */
  protected readonly visibleProducts = computed(() => {
    const chosen = this.tag();
    const all = this.shop.products();
    return chosen ? all.filter((p) => p.tags.includes(chosen)) : all;
  });

  private readonly heading = viewChild<ElementRef<HTMLElement>>('pageHeading');

  protected readonly panelOpen = signal(false);
  protected readonly editing = signal<Product | null>(null);
  protected readonly removeTarget = signal<Product | null>(null);
  protected readonly removing = signal(false);
  protected readonly removeError = signal<string | null>(null);
  protected readonly notice = signal('');
  protected readonly actionError = signal<string | null>(null);

  constructor() {
    // Loads when the page opens, and again whenever the admin logs in or out,
    // so hidden items appear for the admin and disappear for everyone else.
    toObservable(this.auth.isLoggedIn)
      .pipe(takeUntilDestroyed())
      .subscribe(() => void this.shop.load());

    // The navbar's Add product link: open the form (admins only), then remove ?add=1 from the address.
    toObservable(this.add)
      .pipe(takeUntilDestroyed())
      .subscribe((value) => {
        if (!value) return;
        if (this.auth.isLoggedIn()) {
          this.panelOpen.set(true);
        }
        void this.router.navigate([], {
          queryParams: { add: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      });
  }

  /** Puts the chosen tag in the address (?tag=jackets), or clears it for 'All'. */
  protected setTag(tag: string | null): void {
    void this.router.navigate([], { queryParams: { tag }, queryParamsHandling: 'merge' });
  }

  protected async toggleActive(product: Product): Promise<void> {
    this.notice.set('');
    this.actionError.set(null);
    try {
      await this.shop.setActive(product._id, !product.isActive);
      this.notice.set(`${product.name} is now ${product.isActive ? 'hidden from' : 'visible in'} the shop.`);
    } catch (err) {
      this.actionError.set(this.messageFor(err));
    }
  }

  protected askRemove(product: Product): void {
    this.removeError.set(null);
    this.removeTarget.set(product);
  }

  protected async confirmRemove(product: Product): Promise<void> {
    this.removing.set(true);
    this.removeError.set(null);
    try {
      await this.shop.remove(product._id);
      this.removeTarget.set(null);
      this.notice.set(`${product.name} was removed.`);
      // The Remove button no longer exists, so put focus on the page heading instead of losing it.
      afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
    } catch (err) {
      this.removeError.set(this.messageFor(err));
    } finally {
      this.removing.set(false);
    }
  }

  private messageFor(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 409 && typeof err.error?.message === 'string') return err.error.message;
      if (err.status === 401) return 'Your session expired. Log in again.';
      if (err.status === 404) return 'That item no longer exists. The list has been refreshed.';
      if (err.status === 0) return "Can't reach the server. Nothing was changed.";
    }
    return 'Something went wrong. Nothing was changed.';
  }
}
