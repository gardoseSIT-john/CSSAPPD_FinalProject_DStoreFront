import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `
    <main class="wrap state">
      <p class="kicker">Error 404</p>
      <h1 class="page-title">Page not found</h1>
      <p class="lead">This address doesn't lead anywhere.</p>
      <a class="btn-ghost" routerLink="/">Back to the shop</a>
    </main>
  `,
  styles: `
    .state {
      padding-top: 110px;
      padding-bottom: 110px;
      text-align: center;
    }
    .lead {
      margin: 0 0 28px;
      color: var(--text);
    }
  `,
})
export class NotFoundPage {}
