import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ShopSettings } from './order.model';

/** Meet-up places and payment details, set by the admin on the Settings page. */
@Injectable({ providedIn: 'root' })
export class ShopSettingsService {
  private readonly http = inject(HttpClient);

  readonly settings = signal<ShopSettings | null>(null);
  readonly error = signal<string | null>(null);

  async load(): Promise<ShopSettings | null> {
    this.error.set(null);
    try {
      const settings = await firstValueFrom(this.http.get<ShopSettings>(`${environment.apiUrl}/settings`));
      this.settings.set(settings);
      return settings;
    } catch {
      this.error.set('Could not load the shop settings. Check your connection and try again.');
      return null;
    }
  }

  /** Admin only. Errors are passed on to the caller. */
  async save(settings: ShopSettings): Promise<ShopSettings> {
    const saved = await firstValueFrom(this.http.put<ShopSettings>(`${environment.apiUrl}/admin/settings`, settings));
    this.settings.set(saved);
    return saved;
  }
}
