import { Component, inject, model, signal } from '@angular/core';

import { cloudinaryUrl } from '../shop-window/cloudinary-image';
import { ImageUploadService } from './image-upload.service';

/** Product pictures, Kenz style: tiles with Cover / Make cover / ×, and an Upload tile. */
@Component({
  selector: 'app-image-uploader',
  template: `
    <span class="adm-label req" id="images-label">Product images</span>
    <ul class="images" aria-labelledby="images-label">
      @for (url of urls(); track url; let i = $index) {
        <li class="pic">
          <img [src]="thumb(url)" [alt]="'Image ' + (i + 1) + (i === 0 ? ' (cover)' : '')" />
          @if (i === 0) {
            <span class="cover">Cover</span>
          } @else {
            <button type="button" class="make-cover" [attr.aria-label]="'Make image ' + (i + 1) + ' the cover'" (click)="makeCover(i)">
              Make cover
            </button>
          }
          <button type="button" class="remove" [attr.aria-label]="'Remove image ' + (i + 1)" (click)="remove(url)">×</button>
        </li>
      }
      @if (urls().length < maxImages) {
        <li>
          <label class="add">
            <input
              type="file"
              class="sr-only"
              accept="image/jpeg,image/png,image/webp"
              multiple
              aria-describedby="images-hint"
              [disabled]="busy()"
              (change)="onFilesSelected($event)"
            />
            <span class="plus" aria-hidden="true">+</span>
            <span>{{ busy() ? 'Uploading…' : 'Upload' }}</span>
          </label>
        </li>
      }
    </ul>
    <p id="images-hint" class="adm-hint">
      Up to {{ maxImages }} images, JPG, PNG or WebP, 5 MB each. The first one is the cover customers see.
    </p>
    @if (busy()) {
      <p class="sr-only" role="status">Uploading…</p>
    }
    @if (error()) {
      <p role="alert" class="adm-error">{{ error() }}</p>
    }
  `,
  styles: `
    .images {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin: 0;
      padding: 14px;
      list-style: none;
      border: 1px dashed var(--a-line-strong);
      border-radius: 12px;
      background: var(--paper);
    }
    .pic { position: relative; width: 104px; height: 104px; overflow: hidden; border: 1px solid var(--a-line); border-radius: 10px; }
    .pic img { width: 100%; height: 100%; object-fit: cover; }
    .cover, .make-cover {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      padding: 4px;
      border: 0;
      background: rgba(0, 0, 0, 0.7);
      color: #fff;
      font-family: var(--mono);
      font-size: 0.58rem;
      letter-spacing: 0.12em;
      text-align: center;
      text-transform: uppercase;
    }
    .make-cover { opacity: 0; cursor: pointer; transition: opacity 0.2s ease; }
    .pic:hover .make-cover, .make-cover:focus-visible { opacity: 1; }
    .remove {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 24px;
      height: 24px;
      border: 0;
      border-radius: 50%;
      background: rgba(0, 0, 0, 0.75);
      color: #fff;
      font-size: 1rem;
      line-height: 1;
      cursor: pointer;
    }
    .remove:hover { background: var(--a-red); }
    .add {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      width: 104px;
      height: 104px;
      border: 1px dashed var(--a-line-strong);
      border-radius: 10px;
      color: var(--a-muted);
      font-family: var(--mono);
      font-size: 0.62rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      cursor: pointer;
    }
    .add:hover, .add:focus-within { border-color: #fff; color: #fff; }
    .plus { font-size: 1.8rem; font-weight: 300; line-height: 1; }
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

  protected thumb(url: string): string {
    return cloudinaryUrl(url, 220);
  }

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

  protected makeCover(index: number): void {
    this.urls.update((current) => [current[index], ...current.filter((_, i) => i !== index)]);
  }

  // Only detaches the URL from this product. The file stays on Cloudinary.
  protected remove(url: string): void {
    this.urls.update((current) => current.filter((u) => u !== url));
  }
}
