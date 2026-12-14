import { apiRequest } from './http.js';

export function getFavorites(accessToken, branchId, { q = '', category = '', page = 1, pageSize = 5 } = {}) {
  if (!branchId) throw new Error('Selecciona una tienda.');
  const params = new URLSearchParams({ branch_id: branchId, page: String(page), page_size: String(pageSize) });
  if (q.trim()) params.set('q', q.trim());
  if (category.trim()) params.set('category', category.trim());
  return apiRequest(`/me/favorites?${params}`, { accessToken });
}

export function saveFavorite(accessToken, productId) {
  return apiRequest('/me/favorites', { accessToken, method: 'POST', body: { product_id: productId } });
}

export function removeFavorite(accessToken, productId) {
  return apiRequest(`/me/favorites/${encodeURIComponent(productId)}`, { accessToken, method: 'DELETE' });
}
