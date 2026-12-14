import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppStateProvider } from './context/AppStateContext';
import { CartPage } from './pages/CartPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { ItemConstructorPage } from './pages/ItemConstructorPage';
import { MenuPage } from './pages/MenuPage';
import { OperatorPage } from './pages/OperatorPage';
import { OrdersHistoryPage } from './pages/OrdersHistoryPage';
import { OrderStatusPage } from './pages/OrderStatusPage';
import { ProfilePage } from './pages/ProfilePage';

export function App() {
  return (
    <AppStateProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<MenuPage />} />
          <Route path="/item/:id" element={<ItemConstructorPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/orders" element={<OrdersHistoryPage />} />
          <Route path="/orders/:id" element={<OrderStatusPage />} />
          <Route path="/operator" element={<OperatorPage />} />
        </Routes>
      </BrowserRouter>
    </AppStateProvider>
  );
}

export default App;
