import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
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
import { apiFetch, hapticImpact, initTelegramApp } from '../lib/tg';
import {
  AppStateContext,
  type AddToCartPayload,
  type AppStateValue,
  type UpdateCartItemPayload,
} from './useAppState';

interface CartApiResponse {
  items: CartItem[];
  subtotalPrice: number;
  totalCount: number;
  deliveryFee: number;
  freeDeliveryFrom: number;
}

const DEFAULT_MODIFIERS: ModifiersCatalog = {
  sizes: [],
  addons: [],
  sauces: [],
  exclusions: [],
};

const DEFAULT_DELIVERY: DeliveryConfig = {
  fee: 25,
  freeFrom: 250,
};

const CART_CACHE_KEY = 'shawwerma_cart_cache_v1';

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [modifiers, setModifiers] = useState<ModifiersCatalog>(DEFAULT_MODIFIERS);
  const [pickupPoints, setPickupPoints] = useState<PickupPoint[]>([]);
  const [deliveryConfig, setDeliveryConfig] = useState<DeliveryConfig>(DEFAULT_DELIVERY);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);

  const [favoriteIdList, setFavoriteIdList] = useState<number[]>([]);
  const [favoriteItems, setFavoriteItems] = useState<MenuItem[]>([]);

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const raw = window.localStorage.getItem(CART_CACHE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [cartLoading, setCartLoading] = useState(false);

  const applyCartState = useCallback((nextItems: CartItem[]) => {
    setCartItems(nextItems);
    try {
      window.localStorage.setItem(CART_CACHE_KEY, JSON.stringify(nextItems));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const refreshMenu = useCallback(async () => {
    setMenuLoading(true);
    try {
      const data = await apiFetch<{
        categories?: Category[];
        items?: MenuItem[];
        modifiers?: ModifiersCatalog;
        pickupPoints?: PickupPoint[];
        deliveryConfig?: DeliveryConfig;
      }>('/api/menu');
      setCategories(data.categories ?? []);
      setItems(data.items ?? []);
      setModifiers(data.modifiers ?? DEFAULT_MODIFIERS);
      setPickupPoints(data.pickupPoints ?? []);
      if (data.deliveryConfig) setDeliveryConfig(data.deliveryConfig);
      setMenuError(null);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось загрузить меню');
    } finally {
      setMenuLoading(false);
    }
  }, []);

  const refreshFavorites = useCallback(async () => {
    try {
      const data = await apiFetch<{ favoriteIds: number[]; items: MenuItem[] }>('/api/favorites');
      setFavoriteIdList(data.favoriteIds ?? []);
      setFavoriteItems(data.items ?? []);
    } catch {
      // Ignored when unauthenticated
    }
  }, []);

  const refreshCart = useCallback(async () => {
    setCartLoading(true);
    try {
      const data = await apiFetch<CartApiResponse>('/api/cart');
      applyCartState(data.items ?? []);
    } catch {
      // Keep local cache if offline/unauth
    } finally {
      setCartLoading(false);
    }
  }, [applyCartState]);

  useEffect(() => {
    initTelegramApp();
    let active = true;

    async function bootstrap() {
      await refreshMenu();

      try {
        const me = await apiFetch<{ user: AuthUser; profile: UserProfile }>('/api/me');
        if (!active) return;
        setUser(me.user);
        setProfile(me.profile);
        setAuthError(null);
        await Promise.all([refreshFavorites(), refreshCart()]);
      } catch (err) {
        if (!active) return;
        setUser(null);
        setProfile(null);
        setAuthError(err instanceof Error ? err.message : 'Нет авторизации');
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, [refreshMenu, refreshFavorites, refreshCart]);

  const updateProfile = useCallback(
    async (patch: Parameters<AppStateValue['updateProfile']>[0]) => {
      const res = await apiFetch<{ user: AuthUser; profile: UserProfile }>('/api/me', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setUser(res.user);
      setProfile(res.profile);
      return res.profile;
    },
    []
  );

  const favoriteIds = useMemo(() => new Set(favoriteIdList), [favoriteIdList]);

  const toggleFavorite = useCallback(
    async (menuItemId: number) => {
      hapticImpact('light');
      const wasFav = favoriteIds.has(menuItemId);
      setFavoriteIdList((prev) =>
        wasFav ? prev.filter((id) => id !== menuItemId) : [menuItemId, ...prev]
      );

      try {
        const res = await apiFetch<{ favoriteIds: number[]; items: MenuItem[] }>('/api/favorites', {
          method: 'POST',
          body: JSON.stringify({ menuItemId, action: 'toggle' }),
        });
        setFavoriteIdList(res.favoriteIds ?? []);
        setFavoriteItems(res.items ?? []);
      } catch (err) {
        setFavoriteIdList((prev) =>
          wasFav ? [menuItemId, ...prev] : prev.filter((id) => id !== menuItemId)
        );
        throw err;
      }
    },
    [favoriteIds]
  );

  const addToCart = useCallback(
    async (payload: AddToCartPayload) => {
      hapticImpact('medium');
      const data = await apiFetch<CartApiResponse>('/api/cart', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      applyCartState(data.items ?? []);
    },
    [applyCartState]
  );

  const updateCartItem = useCallback(
    async (cartItemId: number, payload: UpdateCartItemPayload) => {
      hapticImpact('light');
      const data = await apiFetch<CartApiResponse>('/api/cart', {
        method: 'PATCH',
        body: JSON.stringify({ id: cartItemId, ...payload }),
      });
      applyCartState(data.items ?? []);
    },
    [applyCartState]
  );

  const removeCartItem = useCallback(
    async (cartItemId: number) => {
      hapticImpact('light');
      const data = await apiFetch<CartApiResponse>(`/api/cart?id=${cartItemId}`, {
        method: 'DELETE',
      });
      applyCartState(data.items ?? []);
    },
    [applyCartState]
  );

  const clearCart = useCallback(async () => {
    const data = await apiFetch<CartApiResponse>('/api/cart', { method: 'DELETE' });
    applyCartState(data.items ?? []);
  }, [applyCartState]);

  const clearCartLocal = useCallback(() => {
    applyCartState([]);
  }, [applyCartState]);

  const cartSubtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + Number(item.lineTotal), 0),
    [cartItems]
  );
  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const value: AppStateValue = {
    user,
    profile,
    authLoading,
    authError,
    categories,
    items,
    modifiers,
    pickupPoints,
    deliveryConfig,
    menuLoading,
    menuError,
    favoriteIds,
    favoriteItems,
    cartItems,
    cartSubtotal,
    cartCount,
    cartLoading,
    refreshMenu,
    refreshFavorites,
    refreshCart,
    updateProfile,
    toggleFavorite,
    addToCart,
    updateCartItem,
    removeCartItem,
    clearCart,
    clearCartLocal,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}
