export interface PaymentMethod {
  id: string;
  label: string;
  hint: string;
  /** True for methods where the customer must type a reference number (transfers, e-wallets). */
  requiresReference: boolean;
}

// Keep in step with PAYMENT_METHODS in Backend/models/order.js.
// To add a method, add it here and there. A method with requiresReference: true
// makes the form ask for a reference automatically.
export const PAYMENT_METHODS: PaymentMethod[] = [
  {
    id: 'cash_on_delivery',
    label: 'Cash on delivery',
    hint: 'Pay in cash when your order arrives.',
    requiresReference: false,
  },
];
