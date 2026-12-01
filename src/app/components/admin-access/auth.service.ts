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

/** Reads the token's payload (set by the server). Only used for display and expiry, never trusted for access. */
function payloadOf(token: string | null): { exp?: number; username?: string } | null {
  if (!token) return null;
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)) as { exp?: number; username?: string };
  } catch {
    return null;
  }
}

// A token counts as fresh while its "exp" time is still in the future.
function tokenIsFresh(token: string | null): boolean {
  const exp = payloadOf(token)?.exp;
  return typeof exp === 'number' && exp * 1000 > Date.now();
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

  /** The logged-in admin's username, for the greeting. */
  readonly username = computed(() => payloadOf(this.tokenSignal())?.username ?? '');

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

  /** Clears the token and goes to the login page. */
  logout(): void {
    this.clearSession();
    void this.router.navigateByUrl('/admin/login');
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
