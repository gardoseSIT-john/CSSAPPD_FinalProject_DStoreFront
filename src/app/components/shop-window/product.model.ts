export type ProductStatus = 'available' | 'reserved' | 'sold';

/** A product as the API returns it. */
export interface Product {
  _id: string;
  name: string;
  description: string;
  size: string;
  price: number;
  images: string[];
  tags: string[];
  status: ProductStatus;
  isActive: boolean;
  removedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** What the add-product form sends. The server sets status, isActive and removedAt. */
export interface NewProduct {
  name: string;
  description: string;
  size: string;
  price: number;
  images: string[];
  tags: string[];
}
