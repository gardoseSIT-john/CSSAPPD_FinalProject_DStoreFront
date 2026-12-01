import { Component, DOCUMENT, effect, inject, signal } from '@angular/core';
import { ViewportScroller } from '@angular/common';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

import { Intro } from './components/app-shell/intro';
import { SiteFooter } from './components/app-shell/site-footer';
import { SiteHeader } from './components/app-shell/site-header';

const INTRO_KEY = 'introSeen';

// The admin panel has its own sidebar, so the shop header and footer hide there (not on the login page).
const isAdminPanel = (url: string) => url.startsWith('/admin') && !url.startsWith('/admin/login');

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Intro, SiteHeader, SiteFooter],
  template: `
    @if (showIntro()) {
      <app-intro (finished)="onIntroDone()" />
    }

    @if (!inAdminPanel()) {
      <app-site-header />
    }

    <div class="page">
      <router-outlet />
    </div>

    @if (!inAdminPanel()) {
      <app-site-footer />
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
    }
    .page {
      flex: 1;
    }
  `,
})
export class App {
  private readonly document = inject(DOCUMENT);
  private readonly scroller = inject(ViewportScroller);

  // The welcome intro plays once per browser tab, and never on admin pages.
  protected readonly showIntro = signal(this.shouldShowIntro());

  protected readonly inAdminPanel = signal(isAdminPanel(this.document.location.pathname));

  constructor() {
    // Keeps anchor links (#shop, #collections) from hiding under the sticky header.
    this.scroller.setOffset([0, 80]);

    // While the intro is up, the page behind it can't scroll and the hero waits.
    effect(() => this.document.body.classList.toggle('intro-open', this.showIntro()));

    // A new page starts at the top. Changing only ?tag= or ?q= keeps the scroll position,
    // so picking a filter doesn't jump the shopper back up to the hero.
    let lastPath = '';
    inject(Router)
      .events.pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        const [path] = e.urlAfterRedirects.split(/[?#]/);
        const hasAnchor = e.urlAfterRedirects.includes('#');
        if (path !== lastPath && !hasAnchor) {
          this.scroller.scrollToPosition([0, 0]);
        }
        lastPath = path;
        this.inAdminPanel.set(isAdminPanel(path));
      });
  }

  protected onIntroDone(): void {
    this.showIntro.set(false);
    try {
      sessionStorage.setItem(INTRO_KEY, 'yes');
    } catch {
      // Storage blocked: the intro just shows again next time.
    }
  }

  private shouldShowIntro(): boolean {
    if (this.document.location.pathname.startsWith('/admin')) {
      return false;
    }
    try {
      return sessionStorage.getItem(INTRO_KEY) !== 'yes';
    } catch {
      return true;
    }
  }
}
