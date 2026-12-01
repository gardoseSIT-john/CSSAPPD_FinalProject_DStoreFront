import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../admin-access/auth.service';
import { BRAND } from '../app-shell/brand.config';

const TOPICS = ['Orders', 'Products', 'Payments & balance', 'Account & login', 'Something else'];

/** Service Center: write a message and it opens in your email app, addressed to support. */
@Component({
  selector: 'app-admin-service-center',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './admin-service-center.html',
  styleUrl: './admin-service-center.css',
})
export class AdminServiceCenter {
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly brand = BRAND;
  protected readonly topics = TOPICS;
  protected readonly opened = signal(false);

  protected readonly form = this.fb.group({
    name: [inject(AuthService).username(), Validators.required],
    topic: [TOPICS[0]],
    subject: ['', Validators.required],
    message: ['', [Validators.required, Validators.minLength(10)]],
  });

  protected send() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const subject = `[${BRAND.name} Admin · ${v.topic}] ${v.subject}`;
    const body = `${v.message}\n\n— ${v.name}`;
    window.location.href =
      `mailto:${BRAND.supportEmail}` +
      `?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    this.opened.set(true);
  }
}
