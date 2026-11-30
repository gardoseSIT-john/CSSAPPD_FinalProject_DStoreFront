import { Component, DOCUMENT, effect, inject, signal } from '@angular/core';
import { ViewportScroller } from '@angular/common';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { Intro } from './components/intro/intro';
import { SiteHeader } from './components/site-header/site-header';
import { SiteFooter } from './components/site-footer/site-footer';

const INTRO_KEY = 'introSeen';

// admin panel pages have their own sidebar, so the store header/footer hide there
const isAdminPanel = (url: string) =>
  url.startsWith('/admin') && !url.startsWith('/admin/login') && !url.startsWith('/admin/register');

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Intro, SiteHeader, SiteFooter],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly document = inject(DOCUMENT);

  // the welcome intro plays once per browser tab, and never on admin pages
  protected readonly showIntro = signal(this.shouldShowIntro());

  protected readonly inAdminPanel = toSignal(
    inject(Router).events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => isAdminPanel(e.urlAfterRedirects)),
    ),
    { initialValue: isAdminPanel(this.document.location.pathname) },
  );

  constructor() {
    // keep anchor links (#shop, #collections) from hiding under the sticky header
    inject(ViewportScroller).setOffset([0, 80]);

    // while the intro is up, the page behind it can't scroll and the hero waits
    effect(() => this.document.body.classList.toggle('intro-open', this.showIntro()));
  }

  protected onIntroDone(): void {
    this.showIntro.set(false);
    try {
      sessionStorage.setItem(INTRO_KEY, 'yes');
    } catch {
      // storage blocked: the intro just shows again next time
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
