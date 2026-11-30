import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Product, ProductInput } from './product.model';

@Service()
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly api = 'http://localhost:3000/api';

  // ---- store (only active products) ----
  getAll() {
    return this.http.get<Product[]>(`${this.api}/products`);
  }

  getOne(id: string) {
    return this.http.get<Product>(`${this.api}/products/${id}`);
  }

  // ---- admin (all products, needs login) ----
  adminGetAll() {
    return this.http.get<Product[]>(`${this.api}/admin/products`);
  }

  adminGetOne(id: string) {
    return this.http.get<Product>(`${this.api}/admin/products/${id}`);
  }

  create(product: ProductInput) {
    return this.http.post<Product>(`${this.api}/products`, product);
  }

  /** send only the fields that changed, e.g. { price: 500 } */
  update(id: string, changes: Partial<ProductInput>) {
    return this.http.put<Product>(`${this.api}/products/${id}`, changes);
  }

  remove(id: string) {
    return this.http.delete<void>(`${this.api}/products/${id}`);
  }
}
