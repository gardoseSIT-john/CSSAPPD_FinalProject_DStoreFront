export type Fulfilment = 'delivery' | 'meetup';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'awaiting_payment'
  | 'payment_review'
  | 'to_ship'
  | 'shipped'
  | 'completed'
  | 'cancelled';

// Keep in step with STATUS_LABELS in Backend/lib/orderRules.js.
export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Waiting for confirmation',
  confirmed: 'Meet-up confirmed',
  awaiting_payment: 'Waiting for payment',
  payment_review: 'Checking payment',
  to_ship: 'To ship',
  shipped: 'Shipped',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** The usual path of each kind of order, for the progress steps on Track Order. */
export const PATHS: Record<Fulfilment, OrderStatus[]> = {
  delivery: ['awaiting_payment', 'payment_review', 'to_ship', 'shipped', 'completed'],
  meetup: ['pending', 'confirmed', 'completed'],
};

/** What the order form sends to the API. */
export interface NewOrder {
  items: { id: string; quantity: number }[];
  fulfilment: Fulfilment;
  customer: { name: string; contactNumber: string; email: string };
  delivery?: { line1: string; line2: string; city: string; region: string; postalCode: string; notes: string };
  meetup?: { location: string; notes: string };
  acceptedTerms: boolean;
}

/** What the API returns when an order is placed. */
export interface PlacedOrder {
  reference: string;
  total: number;
  status: OrderStatus;
  fulfilment: Fulfilment;
}

/** An item that could not be bought in the wanted quantity. */
export interface UnavailableItem {
  id: string;
  name: string | null;
  wanted: number;
  /** How many are left now (0 = sold out, hidden or removed). */
  available: number;
}

/** What a buyer sees on Track Order. */
export interface TrackedOrder {
  reference: string;
  fulfilment: Fulfilment;
  status: OrderStatus;
  statusLabel: string;
  createdAt: string;
  items: { code: string; name: string; size: string; price: number; quantity: number; image: string }[];
  total: number;
  customer: { name: string };
  delivery: { city: string } | null;
  meetup: { location: string } | null;
  payment: { method: 'qr' | 'cash'; reference: string; proofSent: boolean; rejectedReason: string; paid: boolean };
  refund: { status: 'none' | 'due' | 'done'; amount: number };
  history: { status: OrderStatus; label: string; at: string; note: string }[];
}

/** The shop settings buyers need: meet-up places and how to pay. */
export interface ShopSettings {
  meetupLocations: string[];
  payment: {
    channel: string;
    accountName: string;
    accountNumber: string;
    qrImage: string;
    instructions: string;
  };
}
