import { Component, ElementRef, afterNextRender, inject, output, signal } from '@angular/core';
import { BRAND } from '../brand.config';

@Component({
  selector: 'app-intro',
  imports: [],
  templateUrl: './intro.html',
  styleUrl: './intro.css',
  host: {
    role: 'button',
    tabindex: '0',
    'aria-label': 'Press to enter the store',
    '[class.leaving]': 'leaving()',
    '(click)': 'enter()',
    '(keydown.enter)': 'enter()',
    '(keydown.space)': 'enter()',
  },
})
export class Intro {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly brand = BRAND;
  protected readonly leaving = signal(false);
  readonly finished = output<void>();

  constructor() {
    // focus the intro when it appears so Enter / Space also work
    afterNextRender(() => this.el.nativeElement.focus());
  }

  protected enter(): void {
    if (!this.leaving()) {
      this.leaving.set(true);
      setTimeout(() => this.finished.emit(), 800);
    }
  }
}