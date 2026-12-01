import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';

import { Product } from '../shop-window/product.model';
import { ProductService } from '../shop-window/product.service';

const STORAGE_KEY = 'storefront_cart';

/** Reads the saved product ids. Anything missing, broken or not a list of text gives an empty cart. */
function readSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((value): value is string => typeof value === 'string'))];
  } catch {
    return [];
  }
}

function saveIds(ids: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Storage blocked or full: the cart still works until the page is reloaded.
  }
}

/** One row of the cart page. */
export interface CartLine {
  id: string;
  /** The current product details, or null when the item is hidden, removed or gone. */
  product: Product | null;
  /** True only while the item is still for sale. */
  available: boolean;
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly shop = inject(ProductService);

  // Only product ids are saved, so price and availability are always read fresh from the server.
  private readonly idsSignal = signal<string[]>(readSavedIds());
  private latestRefresh = 0;

  readonly ids = this.idsSignal.asReadonly();

  /** Number of items in the cart (the navbar badge). */
  readonly count = computed(() => this.idsSignal().length);

  /** The cart rows with current details. Filled by refresh(). */
  readonly lines = signal<CartLine[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  /** Total of the items that can still be bought. */
  readonly total = computed(() =>
    this.lines().reduce((sum, line) => (line.available && line.product ? sum + line.product.price : sum), 0),
  );

  readonly hasUnavailable = computed(() => this.lines().some((line) => !line.available));

  /** Ready for checkout: something in the cart, nothing unavailable, nothing still loading. */
  readonly canCheckout = computed(
    () => this.lines().length > 0 && !this.hasUnavailable() && !this.loading() && !this.error(),
  );

  has(id: string): boolean {
    return this.idsSignal().includes(id);
  }

  /** Adds an item. The same item is never added twice. */
  add(id: string): void {
    if (this.has(id)) return;
    const next = [...this.idsSignal(), id];
    this.idsSignal.set(next);
    saveIds(next);
  }

    remove(id: string): void {
    const next = this.idsSignal().filter((existing) => existing !== id);
    this.idsSignal.set(next);
    this.lines.update((lines) => lines.filter((line) => line.id !== id));
    saveIds(next);
  }

  /** Empties the cart (used after an order is placed). */
   clear(): void {
    this.idsSignal.set([]);
    this.lines.set([]);
    saveIds([]);
  }

  /** Reads the current details of every item in the cart from the server. */
  async refresh(): Promise<void> {
    const ids = this.idsSignal();
    const requestId = ++this.latestRefresh;

    if (ids.length === 0) {
      this.lines.set([]);
      this.error.set(null);
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    try {
      const lines = await Promise.all(ids.map((id) => this.fetchLine(id)));
      if (requestId !== this.latestRefresh) return;
      // Items removed while this refresh was running must not come back.
      const current = this.idsSignal();
      this.lines.set(lines.filter((line) => current.includes(line.id)));
    } catch {
      if (requestId === this.latestRefresh) {
        this.error.set('Could not load your cart. Check your connection and try again.');
      }
    } finally {
      if (requestId === this.latestRefresh) {
        this.loading.set(false);
      }
    }
  }

  private async fetchLine(id: string): Promise<CartLine> {
    try {
      const product = await this.shop.getOne(id);
      return { id, product, available: product.status === 'available' };
    } catch (err) {
      // 404 means the item was hidden, removed or no longer exists.
      if (err instanceof HttpErrorResponse && err.status === 404) {
        return { id, product: null, available: false };
      }
      throw err;
    }
  }
}
