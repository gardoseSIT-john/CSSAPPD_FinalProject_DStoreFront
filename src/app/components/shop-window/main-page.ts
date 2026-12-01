import {
  Component,
  DOCUMENT,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import { BRAND } from '../app-shell/brand.config';
import { PRODUCT_TAGS } from '../product-panel/product-tags';
import { CeoNote } from './ceo-note';
import { CollectionLoop } from './collection-loop';
import { HeroCarousel } from './hero-carousel';
import { MarqueeBand } from './marquee-band';
import { ProductCell } from './product-cell';
import { ProductRail } from './product-rail';
import { ProductService } from './product.service';

const SEARCH_DELAY_MS = 300;

@Component({
  selector: 'app-main-page',
  imports: [ProductCell, HeroCarousel, MarqueeBand, CollectionLoop, ProductRail, CeoNote],
  templateUrl: './main-page.html',
  styleUrl: './main-page.css',
})
export class MainPage {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  protected readonly shop = inject(ProductService);

  /** The chosen tag, from /?tag=jackets (withComponentInputBinding). */
  readonly tag = input<string>();

  /** The search text, from /?q=denim. */
  readonly q = input<string>();

  protected readonly brand = BRAND;
  protected readonly tags = PRODUCT_TAGS;

  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');

  /** What is typed in the search box. Filters at once; the address follows a moment later. */
  protected readonly searchText = signal('');
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  /** Pieces that can be bought right now: the hero, collections and featured rail use these. */
  protected readonly forSale = computed(() => this.shop.products().filter((p) => p.stock > 0));

  /** The shelf: the chosen tag and the search text, both applied. */
  protected readonly visibleProducts = computed(() => {
    const chosen = this.tag();
    const query = this.searchText().trim().toLowerCase();
    return this.shop.products().filter(
      (p) =>
        (!chosen || p.tags.includes(chosen)) &&
        (!query ||
          p.name.toLowerCase().includes(query) ||
          p.description.toLowerCase().includes(query) ||
          p.tags.some((t) => t.includes(query))),
    );
  });

  protected readonly filtering = computed(() => !!this.tag() || !!this.searchText().trim());

  constructor() {
    void this.shop.load();

    // When ?q= changes from outside (back button, a shared link), copy it into the box.
    // Skipped while the shopper is typing, so a late address update can't undo their keystrokes.
    effect(() => {
      const fromUrl = this.q() ?? '';
      untracked(() => {
        const typing = this.document.activeElement === this.searchBox()?.nativeElement;
        if (!typing && fromUrl !== this.searchText()) {
          this.searchText.set(fromUrl);
        }
      });
    });
  }

  protected onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchText.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.setQuery({ q: value.trim() || null }, true), SEARCH_DELAY_MS);
  }

  protected clearSearch(): void {
    clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.setQuery({ q: null }, true);
    this.searchBox()?.nativeElement.focus();
  }

  /** Puts the chosen tag in the address (?tag=jackets), or clears it for 'All'. */
  protected setTag(tag: string | null): void {
    this.setQuery({ tag });
  }

  /** A collection tile was clicked: filter by its tag and jump to the shelf. */
  protected pickCollection(tag: string): void {
    this.setQuery({ tag: tag || null });
    this.document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected clearAll(): void {
    clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.setQuery({ tag: null, q: null });
  }

  private setQuery(params: Record<string, string | null>, replaceUrl = false): void {
    void this.router.navigate([], { queryParams: params, queryParamsHandling: 'merge', replaceUrl });
  }
}
