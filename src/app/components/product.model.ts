export interface Product {
  _id: string;
  name: string;
  size: string[];
  description: string;
  tags: string[];
  images: string[];
  price: number;
  stock: number;
  active: boolean; // off = hidden from the store
}

/** what the admin form sends when adding or editing a product */
export type ProductInput = Omit<Product, '_id'>;
