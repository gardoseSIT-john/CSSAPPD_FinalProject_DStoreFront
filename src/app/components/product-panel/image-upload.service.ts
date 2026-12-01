import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';

interface CloudinaryUploadResponse {
  secure_url: string;
}

@Injectable({ providedIn: 'root' })
export class ImageUploadService {
  private readonly http = inject(HttpClient);

  readonly maxBytes = 5 * 1024 * 1024;
  readonly allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

  /** Checks one file, uploads it to Cloudinary and returns its public URL. */
  async upload(file: File): Promise<string> {
    if (!this.allowedTypes.includes(file.type)) {
      throw new Error('Only JPG, PNG or WebP images are allowed.');
    }
    if (file.size > this.maxBytes) {
      throw new Error('Each image must be 5 MB or smaller.');
    }

    const body = new FormData();
    body.append('file', file);
    body.append('upload_preset', environment.cloudinaryUploadPreset);

    // This goes to Cloudinary, not our API, so the auth interceptor adds no token.
    const res = await firstValueFrom(
      this.http.post<CloudinaryUploadResponse>(
        `https://api.cloudinary.com/v1_1/${environment.cloudinaryCloudName}/image/upload`,
        body,
      ),
    );
    return res.secure_url;
  }
}
