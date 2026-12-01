import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AuthService } from '../admin-access/auth.service';
import { BRAND } from '../app-shell/brand.config';

/** The admin layout: sidebar on the left, the chosen page on the right. */
@Component({
  selector: 'app-admin-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.css',
})
export class AdminLayout {
  protected readonly auth = inject(AuthService);
  protected readonly brand = BRAND;
  protected readonly productsOpen = signal(true);
}
