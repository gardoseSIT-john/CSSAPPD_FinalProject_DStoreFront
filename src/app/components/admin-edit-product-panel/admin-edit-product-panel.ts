import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AdminAddProductPanel } from '../admin-add-product-panel/admin-add-product-panel';

/** Edit Product: the same form as Add Product, filled in with the product from the link. */
@Component({
  imports: [AdminAddProductPanel],
  selector: 'app-admin-edit-product-panel',
  styleUrl: './admin-edit-product-panel.css',
  templateUrl: './admin-edit-product-panel.html',
})
export class AdminEditProductPanel {
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
}
