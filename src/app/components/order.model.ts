import { Product } from './product.model';

export type OrderStatus =
  | 'unpaid'
  | 'to_ship'
  | 'shipping'
  | 'delivered'
  | 'failed'
  | 'cancelled'
  | 'returned';

export interface NewOrder {
  product: string; // product _id
  size: string;
  quantity: number;
  customerName: string;
  contact: string;
  dropOff: string; // delivery / drop-off point
}

export interface Order {
  _id: string;
  product: Product | null; // null if the product was deleted
  size: string;
  quantity: number;
  price: number; // price of one piece when ordered
  customerName: string;
  contact: string;
  dropOff: string;
  status: OrderStatus;
  createdAt: string;
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  unpaid: 'Unpaid',
  to_ship: 'To Ship',
  shipping: 'Shipping',
  delivered: 'Delivered',
  failed: 'Failed Delivery',
  cancelled: 'Cancelled',
  returned: 'Return / Refund',
};

/** paid orders that count as sales */
export const SALE_STATUSES: OrderStatus[] = ['to_ship', 'shipping', 'delivered'];

export function orderTotal(o: Order): number {
  return (o.price ?? o.product?.price ?? 0) * (o.quantity ?? 1);
}

/** same calendar day, in the browser's time zone */
export function sameDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}
