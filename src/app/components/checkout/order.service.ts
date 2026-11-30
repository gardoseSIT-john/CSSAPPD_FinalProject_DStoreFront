import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { NewOrder, PlacedOrder } from './order.model';

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);

  /**
   * Places an order. Errors are passed on to the caller:
   * 400 = the details are not valid, 409 = some items were just taken, 429 = too many orders.
   */
  place(order: NewOrder): Promise<PlacedOrder> {
    return firstValueFrom(this.http.post<PlacedOrder>(`${environment.apiUrl}/orders`, order));
  }
}
