import { computed, inject, Service, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { of, tap } from 'rxjs';

const TOKEN_KEY = 'adminToken';
const USER_KEY = 'adminUser';

// TEMPORARY: lets you log in without the backend/database. Remove when MongoDB works.
const TEMP_USER = 'admin';
const TEMP_PASSWORD = 'sirjeremypogi';

@Service()
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly api = 'http://localhost:3000/api';

  private readonly _token = signal<string | null>(sessionStorage.getItem(TOKEN_KEY));
  private readonly _username = signal(sessionStorage.getItem(USER_KEY) ?? '');

  readonly token = this._token.asReadonly();
  readonly username = this._username.asReadonly();
  readonly isLoggedIn = computed(() => this._token() !== null);

  login(username: string, password: string) {
    const request =
      username === TEMP_USER && password === TEMP_PASSWORD
        ? of({ token: 'temp-admin-token' })
        : this.http.post<{ token: string }>(`${this.api}/login`, { username, password });
    return request.pipe(tap(({ token }) => this.save(token, username)));
  }

  register(username: string, password: string) {
    return this.http
      .post<{ token: string }>(`${this.api}/register`, { username, password })
      .pipe(tap(({ token }) => this.save(token, username)));
  }

  logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    this._token.set(null);
    this._username.set('');
  }

  private save(token: string, username: string) {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, username);
    this._token.set(token);
    this._username.set(username);
  }
}
