import { Fulfilment, OrderStatus } from '../checkout/order.model';

export type { OrderStatus } from '../checkout/order.model';

/** One line of an order, as it was when the order was placed. */
export interface AdminOrderItem {
  product: string;
  code: string;
  name: string;
  size: string;
  price: number;
  quantity: number;
  image: string;
}

/** An order as the admin API returns it. */
export interface AdminOrder {
  _id: string;
  reference: string;
  fulfilment: Fulfilment;
  items: AdminOrderItem[];
  total: number;
  customer: { name: string; contactNumber: string; email: string };
  delivery: { line1: string; line2: string; city: string; region: string; postalCode: string; notes: string };
  meetup: { location: string; notes: string };
  payment: {
    method: 'qr' | 'cash';
    reference: string;
    proofUploadedAt: string | null;
    rejectedReason: string;
    paidAt: string | null;
  };
  refund: { status: 'none' | 'due' | 'done'; amount: number; reference: string; note: string; at: string | null };
  status: OrderStatus;
  statusLabel: string;
  statusChangedAt: string;
  history: { status: OrderStatus; at: string; by: 'buyer' | 'admin' | 'system'; note: string }[];
  /** A short reason when the order has waited too long, or null. */
  stale: string | null;
  /** Other orders that used the same payment reference number. */
  duplicateReferenceOf: string[];
  createdAt: string;
  updatedAt: string;
}

/** A button on an order card. */
export interface OrderAction {
  to: OrderStatus;
  label: string;
  kind: 'primary' | 'plain' | 'danger';
  /** 'note' asks for a note first (required for a rejected payment), 'confirm' just asks to confirm. */
  ask?: { title: string; message: string; noteLabel?: string; noteRequired?: boolean; confirmLabel: string };
}

const cancelAsk = (paid: boolean) => ({
  title: 'Cancel this order?',
  message: paid
    ? 'Its stock goes back to the products. The buyer already paid, so a refund will be due.'
    : 'Its stock goes back to the products.',
  noteLabel: 'Reason (the buyer sees it)',
  confirmLabel: 'Cancel order',
});

/**
 * The buttons for each status. Keep in step with ADMIN_STEPS in Backend/lib/orderRules.js
 * (the server refuses any other step).
 */
export function actionsFor(order: AdminOrder): OrderAction[] {
  const paid = Boolean(order.payment.paidAt);
  const cancel: OrderAction = { to: 'cancelled', label: 'Cancel', kind: 'danger', ask: cancelAsk(paid) };
  switch (order.status) {
    // meet-up
    case 'pending':
      return [{ to: 'confirmed', label: 'Confirm meet-up', kind: 'primary' }, cancel];
    case 'confirmed':
      return [
        {
          to: 'completed',
          label: 'Completed, paid in cash',
          kind: 'primary',
          ask: {
            title: 'Complete this meet-up?',
            message: `Only if you met the buyer and received the cash. This counts as a sale.`,
            confirmLabel: 'Mark completed',
          },
        },
        cancel,
      ];
    // delivery
    case 'awaiting_payment':
      return [
        {
          to: 'to_ship',
          label: 'Mark as paid',
          kind: 'plain',
          ask: {
            title: 'Mark as paid?',
            message: 'Only if you received the money another way (for example a screenshot on Messenger). This counts as a sale.',
            noteLabel: 'How it was paid (optional)',
            confirmLabel: 'Mark as paid',
          },
        },
        cancel,
      ];
    case 'payment_review':
      return [
        { to: 'to_ship', label: 'Approve payment', kind: 'primary' },
        {
          to: 'awaiting_payment',
          label: 'Reject payment',
          kind: 'plain',
          ask: {
            title: 'Reject this payment?',
            message: 'The order goes back to Waiting for payment and the buyer is asked to send a new screenshot.',
            noteLabel: 'What is wrong (the buyer sees it)',
            noteRequired: true,
            confirmLabel: 'Reject payment',
          },
        },
        cancel,
      ];
    case 'to_ship':
      return [{ to: 'shipped', label: 'Mark shipped', kind: 'primary', ask: { title: 'Mark as shipped?', message: 'Add the courier and tracking number if you have them.', noteLabel: 'Courier / tracking (optional, the buyer sees it)', confirmLabel: 'Mark shipped' } }, cancel];
    case 'shipped':
      return [
        { to: 'completed', label: 'Mark delivered', kind: 'primary' },
        { ...cancel, label: 'Failed / returned' },
      ];
    default:
      return [];
  }
}
