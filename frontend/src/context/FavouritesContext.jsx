import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { userLibraryService } from '../services/user-library.js';
import { apiMessage } from '../services/api.js';
import { useToast } from './ToastContext.jsx';

const FavouritesContext = createContext(null);

export function FavouritesProvider({ children }) {
  const { user } = useAuth();
  const notify = useToast();
  const [favourites, setFavourites] = useState([]);
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const [loading, setLoading] = useState(Boolean(user));

  useEffect(() => {
    const controller = new AbortController();
    if (!user) { setFavourites([]); setLoading(false); return () => controller.abort(); }
    setLoading(true);
    userLibraryService.listFavourites().then((items) => { if (!controller.signal.aborted) setFavourites(items); })
      .catch((error) => { if (!controller.signal.aborted) notify(apiMessage(error, 'Favourites could not be loaded.'), 'error'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [user?.id, notify]);

  const toggle = useCallback(async (bookId) => {
    if (!user) throw new Error('Sign in to save favourites');
    setPendingIds((current) => new Set(current).add(bookId));
    try {
      const existing = favourites.find((item) => item.book?._id === bookId);
      if (existing) {
        await userLibraryService.removeFavourite(bookId);
        setFavourites((current) => current.filter((item) => item.book?._id !== bookId));
      } else {
        const created = await userLibraryService.addFavourite(bookId);
        setFavourites((current) => [created, ...current.filter((item) => item.book?._id !== bookId)]);
      }
    } finally {
      setPendingIds((current) => { const next = new Set(current); next.delete(bookId); return next; });
    }
  }, [favourites, user]);

  const ids = favourites.map((item) => item.book?._id).filter(Boolean);
  const value = useMemo(() => ({
    favourites, books: favourites.map((item) => item.book).filter(Boolean), ids, loading, pendingIds,
    toggle, isFavourite: (id) => ids.includes(id),
  }), [favourites, ids, loading, pendingIds, toggle]);
  return <FavouritesContext.Provider value={value}>{children}</FavouritesContext.Provider>;
}

export function useFavourites() {
  const context = useContext(FavouritesContext);
  if (!context) throw new Error('useFavourites must be used within FavouritesProvider');
  return context;
}
