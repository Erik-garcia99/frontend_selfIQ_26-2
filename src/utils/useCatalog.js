import { useCallback, useEffect, useState } from 'react';
import { getCustomerCategories, getCustomerProducts } from '../services/customerService';
import { describeError } from './errorMessages';

// Tamaño de página acordado para el catálogo del personal.
export const CATALOG_PAGE_SIZE = 7;

const empty = { items: [], total: 0, totalPages: 1, categories: [] };

/**
 * Catálogo paginado y filtrado con datos reales. Usa los endpoints de lectura
 * que ya existen: no hay contratos nuevos ni datos de ejemplo.
 */
export function useCatalog({ accessToken, branchId, q = '', category = '', page = 1, enabled = true }) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({ loading: true, error: '', ...empty });
  const key = `${accessToken}|${branchId}|${q}|${category}|${page}|${enabled}|${version}`;
  const [previousKey, setPreviousKey] = useState(key);
  // Reiniciar durante el render evita cascadas de renders dentro del effect.
  if (previousKey !== key) {
    setPreviousKey(key);
    setState({ loading: true, error: '', ...empty });
  }
  const reload = useCallback(() => setVersion(value => value + 1), []);

  useEffect(() => {
    if (!enabled || !branchId || !accessToken) return undefined;
    let active = true;
    Promise.all([
      getCustomerProducts(accessToken, branchId, { q, category, page, pageSize: CATALOG_PAGE_SIZE }),
      getCustomerCategories(accessToken, branchId),
    ]).then(([products, classification]) => {
      if (!active) return;
      setState({
        loading: false,
        error: '',
        items: (Array.isArray(products?.items) ? products.items : []).map(item => ({
          id: item.id,
          name: item.name || '',
          sku: item.sku || '',
          salePrice: item.sale_price ?? null,
          active: item.is_active !== false,
          category: item.category || '',
          shelfId: item.shelf_id || null,
          shelfName: item.shelf_name || '',
          location: item.location_label || '',
        })),
        total: Number(products?.total || 0),
        totalPages: Math.max(1, Number(products?.total_pages || 1)),
        categories: (Array.isArray(classification?.categories) ? classification.categories : []).filter(Boolean),
      });
    }).catch(error => {
      if (active) setState({ loading: false, error: describeError(error).message, ...empty });
    });
    return () => { active = false; };
  }, [accessToken, branchId, q, category, page, enabled, version]);

  if (!enabled || !branchId || !accessToken) return { loading: false, error: '', ...empty, reload };
  return { ...state, reload };
}
