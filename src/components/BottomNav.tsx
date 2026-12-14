import { NavLink } from 'react-router-dom';
import type { AuthUser } from '../lib/orders';

interface BottomNavProps {
  user: AuthUser | null;
  cartCount: number;
  favoritesCount: number;
}

export function BottomNav({ user, cartCount, favoritesCount }: BottomNavProps) {
  return (
    <nav className="bottom-nav" aria-label="Основная навигация">
      <div className="bottom-nav__inner">
        <NavLink
          to="/"
          end
          className={({ isActive }) => `bottom-nav__item ${isActive ? 'active' : ''}`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
          </svg>
          <span>Меню</span>
        </NavLink>

        <NavLink
          to="/favorites"
          className={({ isActive }) => `bottom-nav__item ${isActive ? 'active' : ''}`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path
              d="M12 20.5s-7.5-4.6-9.5-9.2C.9 7.6 3.5 4 7.2 4c2 0 3.7 1 4.8 2.6C13.1 5 14.8 4 16.8 4c3.7 0 6.3 3.6 4.7 7.3-2 4.6-9.5 9.2-9.5 9.2Z"
              strokeLinejoin="round"
            />
          </svg>
          <span>Избранное</span>
          {favoritesCount > 0 && <span className="bottom-nav__badge">{favoritesCount}</span>}
        </NavLink>

        <NavLink
          to="/cart"
          className={({ isActive }) => `bottom-nav__item ${isActive ? 'active' : ''}`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 7h12l-1 13H7L6 7Z" strokeLinejoin="round" />
            <path d="M9 7a3 3 0 0 1 6 0" />
          </svg>
          <span>Корзина</span>
          {cartCount > 0 && <span className="bottom-nav__badge">{cartCount}</span>}
        </NavLink>

        <NavLink
          to="/orders"
          className={({ isActive }) => `bottom-nav__item ${isActive ? 'active' : ''}`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="5" y="4" width="14" height="16" rx="2" />
            <path d="M9 9h6M9 13h6M9 17h4" strokeLinecap="round" />
          </svg>
          <span>Заказы</span>
        </NavLink>

        {user?.isAdmin && (
          <NavLink
            to="/operator"
            className={({ isActive }) => `bottom-nav__item ${isActive ? 'active' : ''}`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 3v3M12 18v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M3 12h3M18 12h3M4.9 19.1L7 17M17 7l2.1-2.1" strokeLinecap="round" />
              <circle cx="12" cy="12" r="3.5" />
            </svg>
            <span>Админ</span>
          </NavLink>
        )}
      </div>
    </nav>
  );
}
