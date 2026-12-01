import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';

import { MAX_PER_ORDER, Product } from '../shop-window/product.model';
import { ProductService } from '../shop-window/product.service';

const STORAGE_KEY = 'storefront_cart';

/** One saved cart entry. Only the id and quantity are saved; price and stock are always read fresh. */
export interface CartEntry {
  id: string;
  quantity: number;
}

const wholeNumber = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1;

/**
 * Reads the saved cart. Anything broken gives an empty cart.
 * Carts saved by the older version (a plain list of ids) become quantity 1 each.
 */
function readSaved(): CartEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const merged = new Map<string, number>();
    for (const value of parsed) {
      if (typeof value === 'string') {
        merged.set(value, (merged.get(value) ?? 0) + 1);
      } else if (value && typeof value === 'object') {
        const { id, quantity } = value as Record<string, unknown>;
        if (typeof id === 'string' && wholeNumber(quantity)) merged.set(id, (merged.get(id) ?? 0) + quantity);
      }
    }
    return [...merged].map(([id, quantity]) => ({ id, quantity: Math.min(quantity, MAX_PER_ORDER) }));
  } catch {
    return [];
  }
}

function save(entries: CartEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Storage blocked or full: the cart still works until the page is reloaded.
  }
}

/** Why a cart row can't be bought as it is. */
export type CartProblem = 'gone' | 'sold_out' | 'too_many' | null;

/** One row of the cart page. */
export interface CartLine {
  id: string;
  quantity: number;
  /** The current product details, or null when the item is hidden, removed or gone. */
  product: Product | null;
  /** The most this row can be set to right now. 0 when it can't be bought. */
  maxQuantity: number;
  problem: CartProblem;
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly shop = inject(ProductService);

  private readonly entriesSignal = signal<CartEntry[]>(readSaved());
  private latestRefresh = 0;

  readonly entries = this.entriesSignal.asReadonly();

  /** Number of pieces in the cart (the header badge). */
  readonly count = computed(() => this.entriesSignal().reduce((sum, e) => sum + e.quantity, 0));

  /** The cart rows with current details. Filled by refresh(). */
  readonly lines = signal<CartLine[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  /** Total of the rows that can be bought as they are. */
  readonly total = computed(() =>
    this.lines().reduce((sum, line) => (line.problem || !line.product ? sum : sum + line.product.price * line.quantity), 0),
  );

  readonly hasProblems = computed(() => this.lines().some((line) => line.problem !== null));

  /** Ready for checkout: something in the cart, every row buyable, nothing loading. */
  readonly canCheckout = computed(
    () => this.lines().length > 0 && !this.hasProblems() && !this.loading() && !this.error(),
  );

  quantityOf(id: string): number {
    return this.entriesSignal().find((e) => e.id === id)?.quantity ?? 0;
  }

  has(id: string): boolean {
    return this.quantityOf(id) > 0;
  }

  /** Adds pieces of an item (on top of any already in the cart), up to `max`. Returns the new quantity. */
  add(id: string, quantity = 1, max = MAX_PER_ORDER): number {
    const next = Math.min(this.quantityOf(id) + quantity, max, MAX_PER_ORDER);
    this.setQuantity(id, next);
    return next;
  }

  /** Sets how many of an item are in the cart. 0 removes it. */
  setQuantity(id: string, quantity: number): void {
    if (quantity <= 0) {
      this.remove(id);
      return;
    }
    const entries = this.entriesSignal();
    const next = entries.some((e) => e.id === id)
      ? entries.map((e) => (e.id === id ? { id, quantity } : e))
      : [...entries, { id, quantity }];
    this.entriesSignal.set(next);
    this.lines.update((lines) => lines.map((line) => (line.id === id ? describe(id, quantity, line.product) : line)));
    save(next);
  }

  remove(id: string): void {
    const next = this.entriesSignal().filter((e) => e.id !== id);
    this.entriesSignal.set(next);
    this.lines.update((lines) => lines.filter((line) => line.id !== id));
    save(next);
  }

  /** Empties the cart (used after an order is placed). */
  clear(): void {
    this.entriesSignal.set([]);
    this.lines.set([]);
    save([]);
  }

  /** Reads the current price and stock of every item in the cart from the server. */
  async refresh(): Promise<void> {
    const ids = this.entriesSignal().map((e) => e.id);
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
      const products = await Promise.all(ids.map((id) => this.fetch(id)));
      if (requestId !== this.latestRefresh) return;
      // Use the quantities as they are now: rows changed or removed during the refresh stay that way.
      const byId = new Map(ids.map((id, i) => [id, products[i]]));
      this.lines.set(
        this.entriesSignal()
          .filter((e) => byId.has(e.id))
          .map((e) => describe(e.id, e.quantity, byId.get(e.id) ?? null)),
      );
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

  private async fetch(id: string): Promise<Product | null> {
    try {
      return await this.shop.getOne(id);
    } catch (err) {
      // 404 means the item was hidden, removed or no longer exists.
      if (err instanceof HttpErrorResponse && err.status === 404) return null;
      throw err;
    }
  }
}

function describe(id: string, quantity: number, product: Product | null): CartLine {
  if (!product) return { id, quantity, product, maxQuantity: 0, problem: 'gone' };
  const maxQuantity = Math.min(product.stock, MAX_PER_ORDER);
  const problem: CartProblem = product.stock <= 0 ? 'sold_out' : quantity > maxQuantity ? 'too_many' : null;
  return { id, quantity, product, maxQuantity, problem };
}
