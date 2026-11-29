import { ApplicationConfig } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './components/admin-access/auth-interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    // withComponentInputBinding lets route params and ?query values arrive as input() signals.
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor])),
  ],
};
