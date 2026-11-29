import { Component, inject, input, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';

import { environment } from '../../../environments/environment';
import { AuthService } from '../admin-access/auth.service';
import { ProductPanel } from '../product-panel/product-panel';

type ApiState = 'checking' | 'connected' | 'error';

@Component({
  selector: 'app-main-page',
  imports: [ProductPanel],
  template: `
    <main>
      <h1>Main page</h1>
      <p>Placeholder for the product grid (Feature 4).</p>
      <p>Tag in the URL: {{ tag() ?? 'none' }}</p>

      <!-- Temporary: remove after Feature 1 and 2 are signed off. -->
      <p role="status">API: {{ apiState() }}</p>

      @if (auth.isLoggedIn()) {
        <section aria-label="Admin controls">
          <p>Admin mode</p>
          <button type="button" (click)="panelOpen.set(true)">Add product</button>

          <!-- Temporary admin tools from Feature 2. -->
          <button type="button" (click)="auth.logout()">Log out</button>
          <button type="button" (click)="checkSession()">Check admin session</button>
          <p role="status">{{ sessionMessage() }}</p>
        </section>

        @if (panelOpen()) {
          <app-product-panel (closed)="panelOpen.set(false)" />
        }
      }
    </main>
  `,
})
export class MainPage {
  private readonly http = inject(HttpClient);
  protected readonly auth = inject(AuthService);

  // Filled from /?tag=... thanks to withComponentInputBinding().
  readonly tag = input<string>();

  protected readonly apiState = signal<ApiState>('checking');
  protected readonly sessionMessage = signal('');
  protected readonly panelOpen = signal(false);

  constructor() {
    this.http
      .get<{ status: string; database: string }>(`${environment.apiUrl}/health`)
      .subscribe({
        next: (res) =>
          this.apiState.set(res.status === 'ok' && res.database === 'connected' ? 'connected' : 'error'),
        error: () => this.apiState.set('error'),
      });
  }

  // Calls a protected endpoint. If the token is bad, the interceptor logs you out.
  protected checkSession(): void {
    this.http.get<{ ok: boolean; admin: string }>(`${environment.apiUrl}/admin/ping`).subscribe({
      next: (res) => this.sessionMessage.set(`Session OK for ${res.admin}`),
      error: () => this.sessionMessage.set('Session check failed'),
    });
  }
}
