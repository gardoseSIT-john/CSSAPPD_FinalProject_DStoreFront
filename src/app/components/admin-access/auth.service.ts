import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';

const TOKEN_KEY = 'admin_token';

function readStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

// A token counts as fresh while its "exp" time (set by the server) is still in the future.
function tokenIsFresh(token: string | null): boolean {
  if (!token) return false;
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(payload)) as { exp?: number };
    return typeof exp === 'number' && exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly tokenSignal = signal<string | null>(readStoredToken());

  /** The raw token, used by the interceptor. */
  readonly token = this.tokenSignal.asReadonly();

  /** True while an unexpired token is stored. Pages use it to show admin controls. */
  readonly isLoggedIn = computed(() => tokenIsFresh(this.tokenSignal()));

  /** Same check for the route guard, read at the moment of navigation. */
  hasValidToken(): boolean {
    return tokenIsFresh(this.tokenSignal());
  }

  async login(username: string, password: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{ token: string }>(`${environment.apiUrl}/login`, { username, password }),
    );
    try {
      sessionStorage.setItem(TOKEN_KEY, res.token);
    } catch {
      // Storage blocked: the token still works until the page is reloaded.
    }
    this.tokenSignal.set(res.token);
  }

  /** Clears the token and returns to the shop. */
  logout(): void {
    this.clearSession();
    void this.router.navigateByUrl('/');
  }

  /** Clears the token without navigating. The interceptor uses it before redirecting to login. */
  clearSession(): void {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore
    }
    this.tokenSignal.set(null);
  }
}
