import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import type { AuthUser } from './lib/orders';
import { apiFetch, initTelegramApp } from './lib/tg';
import { CartPage } from './pages/CartPage';
import { MenuPage } from './pages/MenuPage';
import { OperatorPage } from './pages/OperatorPage';
import { OrdersHistoryPage } from './pages/OrdersHistoryPage';
import { OrderStatusPage } from './pages/OrderStatusPage';

export function App() {
  const [cart, setCart] = useState<Record<number, number>>({});
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    initTelegramApp();
    let active = true;

    apiFetch<{ user: AuthUser }>('/api/me')
      .then((data) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function handleChangeQty(itemId: number, delta: number) {
    setCart((prev) => {
      const nextQty = (prev[itemId] ?? 0) + delta;
      const copy = { ...prev };
      if (nextQty <= 0) {
        delete copy[itemId];
      } else {
        copy[itemId] = nextQty;
      }
      return copy;
    });
  }

  function handleClearCart() {
    setCart({});
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={<MenuPage user={user} cart={cart} onChangeQty={handleChangeQty} />}
        />
        <Route
          path="/cart"
          element={<CartPage cart={cart} onChangeQty={handleChangeQty} onClearCart={handleClearCart} />}
        />
        <Route path="/orders" element={<OrdersHistoryPage />} />
        <Route path="/orders/:id" element={<OrderStatusPage />} />
        <Route
          path="/operator"
          element={<OperatorPage user={user} authLoading={authLoading} />}
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
