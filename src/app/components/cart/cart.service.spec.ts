import { TestBed } from '@angular/core/testing';

import { Product } from '../shop-window/product.model';
import { ProductService } from '../shop-window/product.service';
import { CartService } from './cart.service';

function product(id: string): Product {
  return {
    _id: id,
    name: `Item ${id}`,
    description: '',
    size: 'M',
    price: 100,
    stock: 3,
    images: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'],
    tags: [],
    isActive: true,
    removedAt: null,
    createdAt: '',
    updatedAt: '',
  };
}

describe('CartService', () => {
  // Each getOne call waits until the test answers it, so a refresh can be left "in flight".
  let pending: { id: string; resolve: (p: Product) => void }[];
  let cart: CartService;

  beforeEach(() => {
    localStorage.clear();
    pending = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ProductService,
          useValue: {
            getOne: (id: string) => new Promise<Product>((resolve) => pending.push({ id, resolve })),
          },
        },
      ],
    });
    cart = TestBed.inject(CartService);
  });

  function answerAll(): void {
    for (const call of pending.splice(0)) call.resolve(product(call.id));
  }

  it('finishes loading when an item is removed while the cart is still loading', async () => {
    cart.add('a');
    cart.add('b');

    const refreshing = cart.refresh();
    expect(cart.loading()).toBe(true);

    cart.remove('a');
    answerAll();
    await refreshing;

    expect(cart.loading()).toBe(false);
    expect(cart.lines().map((line) => line.id)).toEqual(['b']);
    expect(cart.canCheckout()).toBe(true);
  });

  it('finishes loading and stays empty when the cart is cleared during a refresh', async () => {
    cart.add('a');

    const refreshing = cart.refresh();
    cart.clear();
    answerAll();
    await refreshing;

    expect(cart.loading()).toBe(false);
    expect(cart.lines()).toEqual([]);
    expect(cart.count()).toBe(0);
  });

  it('adds up quantities, never above the limit given', () => {
    cart.add('a', 2, 3);
    cart.add('a', 2, 3);
    expect(cart.quantityOf('a')).toBe(3);
    expect(cart.count()).toBe(3);
  });

  it('turns a cart saved by the old version (list of ids) into quantity 1 each', () => {
    localStorage.setItem('storefront_cart', JSON.stringify(['a', 'b', 'a', 7, null]));
    const fresh = TestBed.runInInjectionContext(() => new CartService());
    expect(fresh.entries()).toEqual([
      { id: 'a', quantity: 2 },
      { id: 'b', quantity: 1 },
    ]);
  });

  it('blocks checkout when a row asks for more than is left', async () => {
    cart.add('a', 5, 20);
    const refreshing = cart.refresh();
    answerAll(); // stock is 3
    await refreshing;
    expect(cart.lines()[0].problem).toBe('too_many');
    expect(cart.canCheckout()).toBe(false);

    cart.setQuantity('a', 3);
    expect(cart.lines()[0].problem).toBeNull();
    expect(cart.total()).toBe(300);
    expect(cart.canCheckout()).toBe(true);
  });

  it('ignores an older refresh that finishes after a newer one', async () => {
    cart.add('a');

    const first = cart.refresh();
    const second = cart.refresh();
    // Answer the newer request first, then the older one.
    pending[1].resolve({ ...product('a'), price: 200 });
    await second;
    pending[0].resolve({ ...product('a'), price: 100 });
    await first;

    expect(cart.total()).toBe(200);
    expect(cart.loading()).toBe(false);
  });
});