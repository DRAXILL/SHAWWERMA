import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { initTelegramApp } from './lib/tg';
import { MenuPage } from './pages/MenuPage';
import { CartPage } from './pages/CartPage';
import { OrderStatusPage } from './pages/OrderStatusPage';

export function App() {
  const [cart, setCart] = useState<Record<number, number>>({});

  useEffect(() => {
    initTelegramApp();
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
        <Route path="/" element={<MenuPage cart={cart} onChangeQty={handleChangeQty} />} />
        <Route
          path="/cart"
          element={<CartPage cart={cart} onChangeQty={handleChangeQty} onClearCart={handleClearCart} />}
        />
        <Route path="/orders/:id" element={<OrderStatusPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;