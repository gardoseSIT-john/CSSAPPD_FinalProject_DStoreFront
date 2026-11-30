export type OrderStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

/** One item of an order, as it was when the order was placed. */
export interface AdminOrderItem {
  product: string;
  name: string;
  size: string;
  price: number;
  image: string;
}

/** An order as the admin API returns it. */
export interface AdminOrder {
  _id: string;
  reference: string;
  items: AdminOrderItem[];
  total: number;
  customer: {
    name: string;
    contactNumber: string;
    email: string;
  };
  delivery: {
    line1: string;
    line2: string;
    city: string;
    region: string;
    postalCode: string;
    notes: string;
  };
  payment: {
    method: string;
    reference: string;
  };
  acceptedTerms: boolean;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
}
