export const promotionStateLabels = {
  current: 'Vigente', changed: 'Promoción modificada', expired: 'Vencida', cancelled: 'Cancelada',
};

export function notificationDate(value, timezone) {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return 'Fecha sin informar';
  try {
    return new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short', timeZone: timezone || 'UTC' }).format(date);
  } catch {
    return new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }).format(date) + ' UTC';
  }
}

export function notificationConditions(conditions = {}) {
  const parts = [];
  const price = conditions.promotion_price;
  if (price != null && Number.isFinite(Number(price)) && Number(price) >= 0) {
    parts.push(`Precio anunciado: ${Number(price).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 4 })}`);
  }
  if (conditions.related_product_name) parts.push(`Producto complementario: ${conditions.related_product_name}`);
  if (Number.isInteger(conditions.min_quantity) && conditions.min_quantity > 0) parts.push(`Cantidad mínima: ${conditions.min_quantity}`);
  return parts.join(' · ');
}
