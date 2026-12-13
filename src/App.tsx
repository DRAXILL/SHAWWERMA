import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { getTelegramWebApp, initTelegramApp } from './lib/tg';
import { MenuPage } from './pages/MenuPage';
import { CartPage } from './pages/CartPage';
import { OrdersHistoryPage } from './pages/OrdersHistoryPage';
import { OrderStatusPage } from './pages/OrderStatusPage';

interface AppRoutesProps {
  cart: Record<number, number>;
  onChangeQty: (itemId: number, delta: number) => void;
  onClearCart: () => void;
}

function AppRoutes({ cart, onChangeQty, onClearCart }: AppRoutesProps) {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const backButton = getTelegramWebApp()?.BackButton;
    if (!backButton) return;

    const handleBack = () => {
      if (location.pathname.startsWith('/orders/')) {
        navigate('/orders');
      } else if (location.pathname === '/orders') {
        navigate('/');
      } else {
        navigate(-1);
      }
    };

    if (location.pathname === '/') {
      backButton.hide();
    } else {
      backButton.show();
      backButton.onClick(handleBack);
    }

    return () => {
      backButton.offClick(handleBack);
    };
  }, [location.pathname, navigate]);

  return (
    <Routes>
      <Route path="/" element={<MenuPage cart={cart} onChangeQty={onChangeQty} />} />
      <Route
        path="/cart"
        element={<CartPage cart={cart} onChangeQty={onChangeQty} onClearCart={onClearCart} />}
      />
      <Route path="/orders" element={<OrdersHistoryPage />} />
      <Route path="/orders/:id" element={<OrderStatusPage />} />
    </Routes>
  );
}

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
      <AppRoutes cart={cart} onChangeQty={handleChangeQty} onClearCart={handleClearCart} />
    </BrowserRouter>
  );
}

export default App;