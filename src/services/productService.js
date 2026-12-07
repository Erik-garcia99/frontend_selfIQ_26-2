import { apiRequest } from './http.js';

const path = (branchId, productId) =>
  `/branches/${encodeURIComponent(branchId)}/products/${encodeURIComponent(productId)}`;

export function getCatalogProduct(accessToken, branchId, productId) {
  return apiRequest(path(branchId, productId), { accessToken });
}

export function updateCatalogProduct(accessToken, branchId, productId, data) {
  return apiRequest(path(branchId, productId), { method: 'PATCH', accessToken, body: data });
}
