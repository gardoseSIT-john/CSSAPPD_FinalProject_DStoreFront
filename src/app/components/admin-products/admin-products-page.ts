import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

import { ConfirmDialog } from '../dialog/confirm-dialog';
import { ProductPanel } from '../product-panel/product-panel';
import { cloudinaryUrl } from '../shop-window/cloudinary-image';
import { LOW_STOCK, Product } from '../shop-window/product.model';
import { AdminProductService } from './admin-product.service';

type Tab = 'all' | 'active' | 'hidden' | 'low' | 'soldout';

const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'hidden', label: 'Hidden' },
  { key: 'low', label: 'Low stock' },
  { key: 'soldout', label: 'Sold out' },
];

const inTab = (p: Product, tab: Tab): boolean => {
  switch (tab) {
    case 'active':
      return p.isActive;
    case 'hidden':
      return !p.isActive;
    case 'low':
      return p.stock > 0 && p.stock <= LOW_STOCK;
    case 'soldout':
      return p.stock <= 0;
    default:
      return true;
  }
};

/** Manage Products: change stock and price in the table, show or hide, edit in a popup. */
@Component({
  selector: 'app-admin-products-page',
  imports: [RouterLink, ProductPanel, ConfirmDialog],
  templateUrl: './admin-products-page.html',
  styleUrl: './admin-products-page.css',
})
export class AdminProductsPage {
  private readonly router = inject(Router);
  protected readonly service = inject(AdminProductService);

  /** ?tab=low etc. */
  readonly tab = input<Tab>();
  /** ?add=1 opens the Add form (the sidebar's Add Product link). */
  readonly add = input<string>();

  protected readonly tabs = TABS;
  protected readonly lowStock = LOW_STOCK;

  protected readonly query = signal('');
  protected readonly saving = signal<string | null>(null); // id of the product being saved
  protected readonly notice = signal('');
  protected readonly error = signal<string | null>(null);

  protected readonly adding = signal(false);
  protected readonly editing = signal<Product | null>(null);
  protected readonly removeTarget = signal<Product | null>(null);
  protected readonly removing = signal(false);
  protected readonly removeError = signal<string | null>(null);

  protected readonly activeTab = computed<Tab>(() => this.tab() ?? 'all');

  protected readonly counts = computed(() => {
    const list = this.service.products();
    const counts = {} as Record<Tab, number>;
    for (const t of TABS) counts[t.key] = list.filter((p) => inTab(p, t.key)).length;
    return counts;
  });

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.service
      .products()
      .filter((p) => inTab(p, this.activeTab()))
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p._id.toLowerCase().includes(q) ||
          p.size.toLowerCase().includes(q) ||
          p.tags.some((t) => t.includes(q)),
      );
  });

  constructor() {
    void this.service.load();

    toObservable(this.add)
      .pipe(takeUntilDestroyed())
      .subscribe((value) => {
        if (!value) return;
        this.adding.set(true);
        void this.router.navigate([], { queryParams: { add: null }, queryParamsHandling: 'merge', replaceUrl: true });
      });
  }

  protected thumb(p: Product): string {
    return cloudinaryUrl(p.images[0], 112);
  }

  /** Stock or price typed into the table. Saved when the box loses focus or Enter is pressed. */
  protected async setNumber(p: Product, field: 'stock' | 'price', el: HTMLInputElement): Promise<void> {
    const old = p[field];
    const raw = Number(el.value);
    const value = field === 'stock' ? Math.floor(raw) : Math.round(raw * 100) / 100;
    const valid = el.value !== '' && Number.isFinite(value) && (field === 'stock' ? value >= 0 : value > 0);
    if (!valid) {
      el.value = String(old);
      this.error.set(field === 'stock' ? 'Stock must be a whole number, 0 or more.' : 'Price must be above 0.');
      return;
    }
    if (value === old) return;

    this.saving.set(p._id);
    this.error.set(null);
    this.notice.set('');
    try {
      if (field === 'stock') {
        await this.service.setStock(p, value);
      } else {
        await this.service.update(p._id, { ...this.asInput(p), price: value }, p.stock);
      }
      this.notice.set(`${p.name}: ${field} is now ${field === 'price' ? value.toFixed(2) : value}.`);
    } catch (err) {
      el.value = String(old);
      this.error.set(this.messageFor(err, p));
    } finally {
      this.saving.set(null);
    }
  }

  protected async toggleActive(p: Product): Promise<void> {
    this.saving.set(p._id);
    this.error.set(null);
    try {
      await this.service.setActive(p, !p.isActive);
      this.notice.set(`${p.name} is now ${p.isActive ? 'hidden from' : 'shown in'} the store.`);
    } catch (err) {
      this.error.set(this.messageFor(err, p));
    } finally {
      this.saving.set(null);
    }
  }

  protected askRemove(p: Product): void {
    this.removeError.set(null);
    this.removeTarget.set(p);
  }

  protected async confirmRemove(p: Product): Promise<void> {
    this.removing.set(true);
    this.removeError.set(null);
    try {
      await this.service.remove(p);
      this.removeTarget.set(null);
      this.notice.set(`${p.name} was removed. Past orders keep their copy of it.`);
      document.getElementById('admin-main')?.focus();
    } catch (err) {
      this.removeError.set(this.messageFor(err, p));
    } finally {
      this.removing.set(false);
    }
  }

  protected onSaved(saved: Product, wasNew: boolean): void {
    this.notice.set(wasNew ? `${saved.name} was added.` : `${saved.name} was saved.`);
  }

  private asInput(p: Product) {
    return {
      name: p.name,
      description: p.description,
      size: p.size,
      price: p.price,
      stock: p.stock,
      images: p.images,
      tags: p.tags,
    };
  }

  private messageFor(err: unknown, p: Product): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 409 && typeof err.error?.message === 'string') {
        // The stock moved (an order came in). Show the real number.
        if (typeof err.error.stock === 'number') this.service.replace({ ...p, stock: err.error.stock });
        return `${p.name}: ${err.error.message}`;
      }
      if (err.status === 400 && Array.isArray(err.error?.errors)) return `${p.name}: ${err.error.errors.join(' ')}`;
      if (err.status === 404) {
        void this.service.load();
        return `${p.name} no longer exists. The list has been refreshed.`;
      }
      if (err.status === 0) return "Can't reach the server. Nothing was changed.";
    }
    return 'Something went wrong. Nothing was changed.';
  }
}
