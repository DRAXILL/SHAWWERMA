import { createContext, useContext } from 'react';
import type {
  AuthUser,
  CartItem,
  Category,
  DeliveryConfig,
  MenuItem,
  ModifiersCatalog,
  PickupPoint,
  UserProfile,
} from '../lib/orders';

export interface AddToCartPayload {
  menuItemId: number;
  sizeId?: number | null;
  addonIds?: number[];
  sauceIds?: number[];
  exclusionIds?: number[];
  quantity?: number;
}

export interface UpdateCartItemPayload {
  quantity?: number;
  delta?: number;
  menuItemId?: number;
  sizeId?: number | null;
  addonIds?: number[];
  sauceIds?: number[];
  exclusionIds?: number[];
}

export interface AppStateValue {
  user: AuthUser | null;
  profile: UserProfile | null;
  authLoading: boolean;
  authError: string | null;
  categories: Category[];
  items: MenuItem[];
  modifiers: ModifiersCatalog;
  pickupPoints: PickupPoint[];
  deliveryConfig: DeliveryConfig;
  menuLoading: boolean;
  menuError: string | null;
  favoriteIds: Set<number>;
  favoriteItems: MenuItem[];
  cartItems: CartItem[];
  cartSubtotal: number;
  cartCount: number;
  cartLoading: boolean;
  refreshMenu: () => Promise<void>;
  refreshFavorites: () => Promise<void>;
  refreshCart: () => Promise<void>;
  updateProfile: (patch: {
    fullName?: string | null;
    phone?: string | null;
    deliveryStreet?: string | null;
    deliveryHouse?: string | null;
    deliveryApartment?: string | null;
    deliveryComment?: string | null;
    lastFulfillmentType?: 'delivery' | 'pickup';
    lastPickupPoint?: string | null;
  }) => Promise<UserProfile>;
  toggleFavorite: (menuItemId: number) => Promise<void>;
  addToCart: (payload: AddToCartPayload) => Promise<void>;
  updateCartItem: (cartItemId: number, payload: UpdateCartItemPayload) => Promise<void>;
  removeCartItem: (cartItemId: number) => Promise<void>;
  clearCart: () => Promise<void>;
  clearCartLocal: () => void;
}

export const AppStateContext = createContext<AppStateValue | null>(null);

export function useAppState(): AppStateValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}
