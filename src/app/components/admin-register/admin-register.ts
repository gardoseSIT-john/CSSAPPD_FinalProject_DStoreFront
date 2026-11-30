import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';
import { MarqueeBand } from '../marquee-band/marquee-band';
import { BRAND } from '../brand.config';

@Component({
  selector: 'app-admin-register',
  imports: [ReactiveFormsModule, RouterLink, MarqueeBand],
  templateUrl: './admin-register.html',
  styleUrl: '../admin-login/admin-login.css',
})
export class AdminRegister {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly marquee = [BRAND.name, 'Admin', 'Underdogs build here', 'Staff only'];

  protected readonly submitting = signal(false);
  protected readonly error = signal('');

  protected readonly form = this.fb.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  protected submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const { username, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.error.set('');
    this.auth.register(username, password).subscribe({
      next: () => this.router.navigateByUrl('/admin'),
      error: (e) => {
        this.submitting.set(false);
        this.error.set(
          e.status === 403
            ? 'Wrong admin password.'
            : e.status === 409
              ? 'That username is already taken.'
              : 'Could not reach the server.',
        );
      },
    });
  }
}
