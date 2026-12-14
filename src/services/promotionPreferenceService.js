import { apiRequest } from './http.js';

export function getPromotionPreference(accessToken, branchId) {
  return apiRequest(`/me/notification-preferences?branch_id=${encodeURIComponent(branchId)}`, { accessToken });
}

export function savePromotionPreference(accessToken, branchId, enabled, expectedUpdatedAt) {
  return apiRequest('/me/notification-preferences', {
    method: 'PATCH', accessToken,
    body: { branch_id: branchId, promotions_opt_in: enabled, expected_updated_at: expectedUpdatedAt },
  });
}

export function validPromotionPreference(data, branchId) {
  return data?.branch_id === branchId && typeof data.promotions_opt_in === 'boolean'
    && (data.updated_at === null ? data.promotions_opt_in === false
      : typeof data.updated_at === 'string' && Number.isFinite(Date.parse(data.updated_at)));
}
