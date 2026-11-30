import { Component, OnInit, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ProductService } from '../product.service';
import { ProductInput } from '../product.model';

const MAX_IMAGES = 8;

/** Add Product form. With a productId it loads that product and edits it instead. */
@Component({
  selector: 'app-admin-add-product-panel',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './admin-add-product-panel.html',
  styleUrl: './admin-add-product-panel.css',
})
export class AdminAddProductPanel implements OnInit {
  readonly productId = input<string>();

  private readonly service = inject(ProductService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly maxImages = MAX_IMAGES;
  protected readonly images = signal<string[]>([]);
  protected readonly imageUrl = signal('');
  protected readonly imageError = signal('');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal('');

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    tags: [''],
    description: [''],
    sizes: [''],
    price: [0, [Validators.required, Validators.min(0)]],
    stock: [0, [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)]],
    active: [true],
  });

  ngOnInit() {
    const id = this.productId();
    if (!id) return;
    this.loading.set(true);
    this.service.adminGetOne(id).subscribe({
      next: (p) => {
        this.form.setValue({
          name: p.name,
          tags: p.tags.join(', '),
          description: p.description ?? '',
          sizes: p.size.join(', '),
          price: p.price,
          stock: p.stock,
          active: p.active,
        });
        this.images.set(p.images);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load this product. Is the backend running?');
        this.loading.set(false);
      },
    });
  }

  // ---------- images ----------
  protected async onFiles(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = ''; // so picking the same file again still works
    this.imageError.set('');

    for (const file of files) {
      if (this.images().length >= MAX_IMAGES) {
        this.imageError.set(`You can add up to ${MAX_IMAGES} images.`);
        break;
      }
      if (!file.type.startsWith('image/')) {
        this.imageError.set(`${file.name} is not an image.`);
        continue;
      }
      try {
        const picture = await shrinkImage(file);
        this.images.update((list) => [...list, picture]);
      } catch {
        this.imageError.set(`Could not read ${file.name}.`);
      }
    }
  }

  protected addUrl() {
    const url = this.imageUrl().trim();
    this.imageError.set('');
    if (!/^https?:\/\/\S+$/i.test(url)) {
      this.imageError.set('Paste a link that starts with http:// or https://');
      return;
    }
    if (this.images().length >= MAX_IMAGES) {
      this.imageError.set(`You can add up to ${MAX_IMAGES} images.`);
      return;
    }
    this.images.update((list) => [...list, url]);
    this.imageUrl.set('');
  }

  protected removeImage(index: number) {
    this.images.update((list) => list.filter((_, i) => i !== index));
  }

  protected makeCover(index: number) {
    this.images.update((list) => [list[index], ...list.filter((_, i) => i !== index)]);
  }

  // ---------- save ----------
  protected toggleActive() {
    this.form.controls.active.setValue(!this.form.controls.active.value);
  }

  protected submit() {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.images().length === 0) return;

    const v = this.form.getRawValue();
    const product: ProductInput = {
      name: v.name.trim(),
      description: v.description.trim(),
      tags: splitList(v.tags),
      size: splitList(v.sizes),
      images: this.images(),
      price: Number(v.price),
      stock: Math.floor(Number(v.stock)),
      active: v.active,
    };

    const id = this.productId();
    const request = id ? this.service.update(id, product) : this.service.create(product);
    this.saving.set(true);
    this.error.set('');
    request.subscribe({
      next: () => this.router.navigateByUrl('/admin/products'),
      error: (e) => {
        this.saving.set(false);
        this.error.set(
          e.status === 413
            ? 'The pictures are too big. Remove one and try again.'
            : (e.error?.error ?? 'Could not save the product. Is the backend running?'),
        );
      },
    });
  }
}

/** "S, M , L," -> ["S", "M", "L"] */
function splitList(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** make an uploaded photo at most 1000px wide/tall and turn it into text the server can store */
async function shrinkImage(file: File, max = 1000): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}
