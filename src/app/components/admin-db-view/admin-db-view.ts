import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ProductService } from '../product.service';
import { Product, ProductInput } from '../product.model';

type Tab = 'all' | 'active' | 'inactive' | 'soldout';

const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'inactive', label: 'Inactive' },
  { key: 'soldout', label: 'Sold Out' },
];

const LOW_STOCK = 5;

/** Manage Products: change price and stock in the table, turn products on/off. */
@Component({
  selector: 'app-admin-db-view',
  imports: [RouterLink],
  templateUrl: './admin-db-view.html',
  styleUrl: './admin-db-view.css',
})
export class AdminDbView {
  private readonly service = inject(ProductService);

  protected readonly tabs = TABS;
  protected readonly lowStock = LOW_STOCK;

  protected readonly items = signal<Product[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly saving = signal<string | null>(null); // id of the product being saved
  protected readonly query = signal('');

  protected readonly tab = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((p) => (p.get('tab') as Tab | null) ?? 'all')),
    { initialValue: 'all' as Tab },
  );

  protected readonly counts = computed(() => {
    const list = this.items();
    return {
      all: list.length,
      active: list.filter((p) => p.active).length,
      inactive: list.filter((p) => !p.active).length,
      soldout: list.filter((p) => p.stock <= 0).length,
    } satisfies Record<Tab, number>;
  });

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.items()
      .filter((p) => matchesTab(p, this.tab()))
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p._id.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)),
      );
  });

  constructor() {
    this.service.adminGetAll().subscribe({
      next: (list) => {
        this.items.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load products. Is the backend running?');
        this.loading.set(false);
      },
    });
  }

  /** price or stock typed into the table; saved when the box loses focus or Enter is pressed */
  protected setNumber(p: Product, field: 'price' | 'stock', input: HTMLInputElement) {
    const old = p[field];
    const raw = Number(input.value);
    const value = field === 'stock' ? Math.floor(raw) : Math.round(raw * 100) / 100;
    if (input.value === '' || !Number.isFinite(value) || value < 0) {
      input.value = String(old);
      return;
    }
    if (value === old) return;
    this.save(p, { [field]: value }, () => (input.value = String(old)));
  }

  protected toggleActive(p: Product) {
    this.save(p, { active: !p.active });
  }

  protected remove(p: Product) {
    if (!confirm(`Delete "${p.name}"? This can't be undone.\n\nTip: turn Active off to just hide it.`)) return;
    this.service.remove(p._id).subscribe({
      next: () => this.items.update((list) => list.filter((x) => x._id !== p._id)),
      error: () => this.error.set(`Could not delete "${p.name}".`),
    });
  }

  private save(p: Product, changes: Partial<ProductInput>, undo?: () => void) {
    this.saving.set(p._id);
    this.error.set('');
    this.service.update(p._id, changes).subscribe({
      next: (updated) => {
        this.items.update((list) => list.map((x) => (x._id === updated._id ? updated : x)));
        this.saving.set(null);
      },
      error: () => {
        undo?.();
        this.error.set(`Could not save "${p.name}". Is the backend running?`);
        this.saving.set(null);
      },
    });
  }
}

function matchesTab(p: Product, tab: Tab): boolean {
  switch (tab) {
    case 'active':
      return p.active;
    case 'inactive':
      return !p.active;
    case 'soldout':
      return p.stock <= 0;
    default:
      return true;
  }
}
