/** A product as the API returns it. */
export interface Product {
  _id: string;
  name: string;
  description: string;
  /** One size per product. */
  size: string;
  price: number;
  /** Pieces left. 0 = sold out. */
  stock: number;
  images: string[];
  tags: string[];
  isActive: boolean;
  removedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** What the admin product form sends. The server sets isActive and removedAt. */
export interface NewProduct {
  name: string;
  description: string;
  size: string;
  price: number;
  stock: number;
  images: string[];
  tags: string[];
}

/** The most of one item a buyer can put in one order (the server has the same limit). */
export const MAX_PER_ORDER = 20;

/** At this many pieces or fewer, the shop shows "Only N left" (FINANCE.md calls it low stock). */
export const LOW_STOCK = 3;
