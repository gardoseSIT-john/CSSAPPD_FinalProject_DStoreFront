import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NewOrder, Order, OrderStatus } from './order.model';

@Service()
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly api = 'http://localhost:3000/api';

  create(order: NewOrder) {
    return this.http.post<{ _id: string }>(`${this.api}/orders`, order);
  }

  // ---- admin ----
  getAll() {
    return this.http.get<Order[]>(`${this.api}/orders`);
  }

  setStatus(id: string, status: OrderStatus) {
    return this.http.patch<Order>(`${this.api}/orders/${id}/status`, { status });
  }
}
