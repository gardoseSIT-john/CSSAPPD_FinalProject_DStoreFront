import { afterNextRender, Component, ElementRef, inject, Injector, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-order-confirmation-page',
  imports: [RouterLink],
  template: `
    <main>
      <h1 #pageHeading tabindex="-1">Thank you, your order is placed</h1>

      <p>Your order reference is:</p>
      <p class="reference">{{ ref() }}</p>
      <p>Keep this number. Quote it if you contact the shop about your order.</p>

      <h2>What happens next</h2>
      <ol>
        <li>We will contact you on the number you gave us to confirm your order.</li>
        <li>Your items are set aside for you while we confirm.</li>
        <li>You pay in cash when your order is delivered.</li>
      </ol>

      <p><a routerLink="/">Continue shopping</a></p>
    </main>
  `,
  styles: `
    .reference {
      display: inline-block;
      margin: 0 0 0.5rem;
      padding: 0.5rem 1rem;
      border: 2px solid #1f3864;
      border-radius: 6px;
      font-size: 1.5rem;
      font-weight: 700;
      letter-spacing: 0.08em;
    }
  `,
})
export class OrderConfirmationPage {
  private readonly injector = inject(Injector);

  /** Filled from the :ref in /order-confirmation/:ref. */
  readonly ref = input<string>();

  private readonly heading = viewChild<ElementRef<HTMLElement>>('pageHeading');

  constructor() {
    // New page after placing the order: move focus to its heading so screen readers start there.
    afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
  }
}
