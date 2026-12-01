import { ApplicationConfig } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './components/admin-access/auth-interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      routes,
      // withComponentInputBinding lets route params and ?query values arrive as input() signals.
      withComponentInputBinding(),
      // Links like /#shop scroll to that section. Scrolling to the top on a new page is done in App,
      // so that changing only the filter (?tag=, ?q=) doesn't jump the page.
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'disabled' }),
    ),
    provideHttpClient(withInterceptors([authInterceptor])),
  ],
};
