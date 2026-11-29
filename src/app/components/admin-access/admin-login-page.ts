import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthService } from './auth.service';

@Component({
  selector: 'app-admin-login-page',
  imports: [ReactiveFormsModule],
  template: `
    <main>
      <h1>Admin login</h1>

      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <div>
          <label for="username">Username</label>
          <input id="username" type="text" formControlName="username" autocomplete="username" />
        </div>

        <div>
          <label for="password">Password</label>
          <input
            id="password"
            type="password"
            formControlName="password"
            autocomplete="current-password"
          />
        </div>

        @if (error()) {
          <p role="alert">{{ error() }}</p>
        }

        <button type="submit" [disabled]="loading()">Log in</button>
      </form>
    </main>
  `,
})
export class AdminLoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(false);

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.error.set('Enter your username and password.');
      return;
    }

    this.error.set(null);
    this.loading.set(true);

    try {
      const { username, password } = this.form.getRawValue();
      await this.auth.login(username, password);
      await this.router.navigateByUrl('/');
    } catch (err) {
      this.error.set(this.messageFor(err));
    } finally {
      this.loading.set(false);
    }
  }

  private messageFor(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 401) return 'Wrong username or password.';
      if (err.status === 429) return 'Too many failed attempts. Try again in 15 minutes.';
      if (err.status === 0) return "Can't reach the server. Check that it is running.";
    }
    return 'Something went wrong. Try again.';
  }
}
