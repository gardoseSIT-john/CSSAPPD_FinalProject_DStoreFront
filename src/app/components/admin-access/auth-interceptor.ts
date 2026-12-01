import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  // The token goes only to this shop's own API, never to Cloudinary or anyone else.
  const isOwnApi = req.url.startsWith(environment.apiUrl);
  const token = auth.token();

  const request =
    isOwnApi && token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(request).pipe(
    catchError((error: unknown) => {
      // A 401 while holding a token means it expired or is invalid: log out and go to login.
      if (error instanceof HttpErrorResponse && error.status === 401 && isOwnApi && token) {
        auth.clearSession();
        void router.navigateByUrl('/admin/login');
      }
      return throwError(() => error);
    }),
  );
};
