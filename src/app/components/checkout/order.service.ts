import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { NewOrder, PlacedOrder, TrackedOrder } from './order.model';

const LAST_ORDER_KEY = 'pitstop_last_order';

/** The reference and contact number of the order just placed, so the next page can show it. */
export interface OrderKey {
  reference: string;
  contactNumber: string;
}

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/orders`;

  /**
   * Places an order. Errors are passed on to the caller:
   * 400 = the details are not valid, 409 = not enough stock, 429 = too many orders.
   */
  place(order: NewOrder): Promise<PlacedOrder> {
    return firstValueFrom(this.http.post<PlacedOrder>(this.url, order));
  }

  /** Looks up an order. 404 = no order with that reference and contact number. */
  track(key: OrderKey): Promise<TrackedOrder> {
    return firstValueFrom(this.http.post<TrackedOrder>(`${this.url}/track`, key));
  }

  /** Sends the payment screenshot (and the optional reference number from the receipt). */
  sendPaymentProof(key: OrderKey, file: File, paymentReference: string): Promise<TrackedOrder> {
    const form = new FormData();
    form.append('reference', key.reference);
    form.append('contactNumber', key.contactNumber);
    form.append('paymentReference', paymentReference);
    form.append('proof', file);
    return firstValueFrom(this.http.post<TrackedOrder>(`${this.url}/payment-proof`, form));
  }

  /** Remembered for this browser tab only, so the confirmation page can load the order. */
  rememberLastOrder(key: OrderKey): void {
    try {
      sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(key));
    } catch {
      // Storage blocked: the buyer can still use Track Order.
    }
  }

  lastOrder(reference: string): OrderKey | null {
    try {
      const saved = JSON.parse(sessionStorage.getItem(LAST_ORDER_KEY) ?? 'null') as OrderKey | null;
      return saved && saved.reference === reference && typeof saved.contactNumber === 'string' ? saved : null;
    } catch {
      return null;
    }
  }
}
