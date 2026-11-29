import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { AuthService } from './auth.service';

// Blocks /admin/** unless an unexpired token is stored.
// This only hides pages. The server's requireAdmin check is the real protection.
export const adminGuard: CanMatchFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.hasValidToken() ? true : router.createUrlTree(['/admin/login']);
};
