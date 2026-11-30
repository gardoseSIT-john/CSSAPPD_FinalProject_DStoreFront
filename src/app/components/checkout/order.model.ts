/** What the order form sends to the API. */
export interface NewOrder {
  /** Product ids from the cart. */
  items: string[];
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
  paymentMethod: string;
  paymentReference: string;
  acceptedTerms: boolean;
}

/** What the API returns when an order is placed. */
export interface PlacedOrder {
  reference: string;
  total: number;
  status: string;
}

/** An item that could not be reserved because someone else got it first. */
export interface UnavailableItem {
  id: string;
  name: string | null;
}
