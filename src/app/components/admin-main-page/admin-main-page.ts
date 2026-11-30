import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../auth.service';
import { BRAND } from '../brand.config';

/** The admin layout: sidebar on the left, the chosen page on the right. */
@Component({
  selector: 'app-admin-main-page',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './admin-main-page.html',
  styleUrl: './admin-main-page.css',
})
export class AdminMainPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly brand = BRAND;
  protected readonly username = this.auth.username;
  protected readonly productsOpen = signal(true);

  protected logout() {
    this.auth.logout();
    this.router.navigateByUrl('/admin/login');
  }
}
