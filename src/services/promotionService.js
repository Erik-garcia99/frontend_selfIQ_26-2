import { apiRequest } from './http.js';

// R14d: promociones de la sucursal publicadas por el personal autorizado.
// Solo existen los endpoints del personal (Fase A). Favoritos, preferencias de
// avisos y bandeja del cliente son otra entrega y no se simulan aquí.

function base(branchId) {
  if (!branchId) throw new Error('Se requiere un identificador de sucursal.');
  return `/branches/${encodeURIComponent(branchId)}/promotions`;
}

export function listPromotions(accessToken, branchId, { q = '', status = '', page = 1, pageSize = 10 } = {}) {
  const params = new URLSearchParams();
  if (page) params.set('page', String(page));
  if (pageSize) params.set('page_size', String(pageSize));
  if (status) params.set('status', status);
  if (q && q.trim()) params.set('q', q.trim());
  return apiRequest(`${base(branchId)}?${params}`, { accessToken });
}

export function createPromotion(accessToken, branchId, promotion) {
  return apiRequest(base(branchId), {
    accessToken, method: 'POST', body: promotion,
  });
}

export function getPromotion(accessToken, branchId, promotionId) {
  if (!promotionId) throw new Error('Se requiere una promoción.');
  return apiRequest(`${base(branchId)}/${encodeURIComponent(promotionId)}`, { accessToken });
}

export function updatePromotion(accessToken, branchId, promotionId, changes) {
  if (!promotionId) throw new Error('Se requiere una promoción.');
  return apiRequest(`${base(branchId)}/${encodeURIComponent(promotionId)}`, {
    accessToken, method: 'PATCH', body: changes,
  });
}

export function publishPromotion(accessToken, branchId, promotionId) {
  if (!promotionId) throw new Error('Se requiere una promoción.');
  return apiRequest(`${base(branchId)}/${encodeURIComponent(promotionId)}/publish`, {
    accessToken, method: 'POST',
  });
}

export function cancelPromotion(accessToken, branchId, promotionId) {
  if (!promotionId) throw new Error('Se requiere una promoción.');
  return apiRequest(`${base(branchId)}/${encodeURIComponent(promotionId)}/cancel`, {
    accessToken, method: 'POST',
  });
}
