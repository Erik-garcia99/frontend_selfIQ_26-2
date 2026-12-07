import { apiRequest } from './http.js';

const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
export function validNotification(item) {
  return !!item && ['id', 'branch_id', 'branch_name', 'product_id', 'product_name', 'message', 'kind_label']
    .every(key => typeof item[key] === 'string' && !!item[key])
    && ['read', 'unread'].includes(item.status)
    && ['current', 'changed', 'expired', 'cancelled'].includes(item.promotion_state)
    && date(item.delivered_at) && date(item.starts_at) && date(item.ends_at)
    && (item.status === 'read' ? date(item.read_at) : item.read_at === null)
    && !!item.conditions && typeof item.conditions === 'object' && !Array.isArray(item.conditions);
}

export async function getNotifications(accessToken, { page = 1, pageSize = 5 } = {}) {
  const query = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  const data = await apiRequest(`/me/notifications?${query}`, { accessToken });
  if (!data || !Array.isArray(data.items) || !data.items.every(validNotification)
    || new Set(data.items.map(item => item.id)).size !== data.items.length
    || !['total', 'unread_count', 'page', 'page_size', 'total_pages'].every(key => Number.isInteger(data[key]))
    || data.total < 0 || data.unread_count < 0 || data.unread_count > data.total
    || data.page !== page || data.page_size !== pageSize || data.total_pages < 1) {
    throw new Error('No pudimos confirmar tus avisos.');
  }
  return data;
}

export async function markNotificationRead(accessToken, id) {
  const data = await apiRequest(`/me/notifications/${encodeURIComponent(id)}/read`, { method: 'POST', accessToken });
  if (data?.id !== id || data.status !== 'read' || !date(data.read_at)) throw new Error('No pudimos confirmar la lectura del aviso.');
  return data;
}
