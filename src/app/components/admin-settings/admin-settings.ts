import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { ShopSettingsService } from '../checkout/shop-settings.service';
import { ImageUploadService } from '../product-panel/image-upload.service';

/** Settings: meet-up places buyers can pick, and the shop QR and account for delivery payments. */
@Component({
  selector: 'app-admin-settings',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './admin-settings.html',
  styles: `
    .layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 18px; align-items: start; }
    .field + .field { margin-top: 16px; }
    .row { display: flex; gap: 8px; margin-bottom: 8px; }
    .row .adm-input { flex: 1; }
    .qr { display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap; margin-bottom: 16px; }
    .qr-img { width: 160px; height: 160px; padding: 8px; border-radius: 12px; background: #fff; object-fit: contain; }
    .qr-empty {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 160px;
      height: 160px;
      border: 1px dashed var(--a-line-strong);
      border-radius: 12px;
      color: var(--a-muted);
      font-size: 0.8rem;
      text-align: center;
    }
    .qr-actions { display: flex; flex-direction: column; gap: 8px; }
    .bar { display: flex; align-items: center; justify-content: flex-end; gap: 12px; flex-wrap: wrap; margin-top: 18px; }
    .bar p { margin: 0 auto 0 0; }
    @media (max-width: 960px) { .layout { grid-template-columns: 1fr; } }
  `,
})
export class AdminSettings {
  private readonly service = inject(ShopSettingsService);
  private readonly uploader = inject(ImageUploadService);

  protected readonly form = new FormGroup({
    meetupLocations: new FormArray<FormControl<string>>([]),
    channel: new FormControl('GCash', { nonNullable: true, validators: [Validators.maxLength(40)] }),
    accountName: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(80)] }),
    accountNumber: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(40)] }),
    instructions: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
  });

  protected readonly qrImage = signal('');
  protected readonly loaded = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly uploading = signal(false);
  protected readonly saving = signal(false);
  protected readonly message = signal('');
  protected readonly errors = signal<string[]>([]);

  protected get locations(): FormArray<FormControl<string>> {
    return this.form.controls.meetupLocations;
  }

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    const settings = await this.service.load();
    if (!settings) {
      this.loadError.set(this.service.error());
      return;
    }
    this.locations.clear();
    for (const place of settings.meetupLocations) this.addLocation(place);
    this.form.patchValue({
      channel: settings.payment.channel,
      accountName: settings.payment.accountName,
      accountNumber: settings.payment.accountNumber,
      instructions: settings.payment.instructions,
    });
    this.qrImage.set(settings.payment.qrImage);
    this.loaded.set(true);
  }

  protected addLocation(value = ''): void {
    this.locations.push(new FormControl(value, { nonNullable: true, validators: [Validators.maxLength(100)] }));
  }

  protected removeLocation(index: number): void {
    this.locations.removeAt(index);
  }

  protected async onQrFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.uploading.set(true);
    this.errors.set([]);
    try {
      this.qrImage.set(await this.uploader.upload(file));
      this.message.set('QR uploaded. Press Save settings to use it.');
    } catch (e) {
      this.errors.set([e instanceof Error ? e.message : 'Upload failed. Try again.']);
    } finally {
      this.uploading.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.message.set('');
    this.errors.set([]);
    if (this.form.invalid) {
      this.errors.set(['Some fields are too long. Shorten them and try again.']);
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    try {
      const saved = await this.service.save({
        meetupLocations: v.meetupLocations.map((l) => l.trim()).filter(Boolean),
        payment: {
          channel: v.channel.trim(),
          accountName: v.accountName.trim(),
          accountNumber: v.accountNumber.trim(),
          instructions: v.instructions.trim(),
          qrImage: this.qrImage(),
        },
      });
      // Show the cleaned list (empty rows and repeats dropped).
      this.locations.clear();
      for (const place of saved.meetupLocations) this.addLocation(place);
      this.message.set('Settings saved. Checkout uses them right away.');
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 400 && Array.isArray(err.error?.errors)) {
        this.errors.set(err.error.errors as string[]);
      } else if (err instanceof HttpErrorResponse && err.status === 0) {
        this.errors.set(["Can't reach the server. Nothing was saved."]);
      } else {
        this.errors.set(['Something went wrong. Nothing was saved.']);
      }
    } finally {
      this.saving.set(false);
    }
  }
}
