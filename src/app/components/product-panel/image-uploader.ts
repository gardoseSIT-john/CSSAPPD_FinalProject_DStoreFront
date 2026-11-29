import { NgOptimizedImage } from '@angular/common';
import { Component, inject, model, signal } from '@angular/core';

import { ImageUploadService } from './image-upload.service';

@Component({
  selector: 'app-image-uploader',
  imports: [NgOptimizedImage],
  template: `
    <div>
      <label for="product-images">Images (up to {{ maxImages }})</label>
      <input
        id="product-images"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        aria-describedby="product-images-hint"
        [disabled]="busy() || urls().length >= maxImages"
        (change)="onFilesSelected($event)"
      />
      <p id="product-images-hint" class="hint">
        @if (urls().length >= maxImages) {
          Maximum of {{ maxImages }} images reached.
        } @else {
          JPG, PNG or WebP, up to 5 MB each.
        }
      </p>
    </div>

    @if (busy()) {
      <p role="status">Uploading…</p>
    }
    @if (error()) {
      <p role="alert" class="error">{{ error() }}</p>
    }

    <ul class="thumbs">
      @for (url of urls(); track url) {
        <li>
          <img [ngSrc]="url" width="96" height="96" [alt]="'Uploaded image ' + ($index + 1)" />
          <button type="button" [attr.aria-label]="'Remove image ' + ($index + 1)" (click)="remove(url)">
            Remove
          </button>
        </li>
      }
    </ul>
  `,
  styles: `
    .hint { margin: 0.25rem 0; font-size: 0.875rem; }
    .error { color: #b00020; margin: 0.25rem 0; }
    .thumbs { display: flex; flex-wrap: wrap; gap: 0.75rem; padding: 0; list-style: none; }
    .thumbs li { display: flex; flex-direction: column; gap: 0.25rem; align-items: flex-start; }
    .thumbs img { object-fit: cover; }
  `,
})
export class ImageUploader {
  private readonly uploader = inject(ImageUploadService);

  /** The uploaded image URLs. The parent binds it with [(urls)]. */
  readonly urls = model<string[]>([]);

  /** True while uploads are running. The parent binds it with [(busy)] to disable its submit button. */
  readonly busy = model(false);

  protected readonly maxImages = 5;
  protected readonly error = signal<string | null>(null);

  protected async onFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = ''; // lets the same file be picked again later
    if (files.length === 0) return;

    const room = this.maxImages - this.urls().length;
    const problems: string[] = [];
    if (files.length > room) {
      problems.push(`Only ${room} more image(s) can be added. The extra files were skipped.`);
    }

    this.error.set(null);
    this.busy.set(true);

    // One at a time. Each success is added right away, so one bad file doesn't lose the rest.
    for (const file of files.slice(0, room)) {
      try {
        const url = await this.uploader.upload(file);
        this.urls.update((current) => [...current, url]);
      } catch (e) {
        const reason = e instanceof Error ? e.message : 'Upload failed. Try again.';
        problems.push(`${file.name}: ${reason}`);
      }
    }

    this.busy.set(false);
    this.error.set(problems.length > 0 ? problems.join(' ') : null);
  }

  // Only detaches the URL from this product. The file stays on Cloudinary.
  protected remove(url: string): void {
    this.urls.update((current) => current.filter((u) => u !== url));
  }
}
