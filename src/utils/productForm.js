// Misma precisión que product.sale_price: numeric(12,4). Vacío nunca es cero.
export function parseSalePrice(value) {
  const text = String(value ?? '').trim().replace(',', '.');
  if (!/^\d{1,8}(?:\.\d{1,4})?$/.test(text)) return null;
  return text;
}

export function productFormErrors({ name, sku, salePrice }) {
  const errors = {};
  if (!name.trim() || name.trim().length > 160) errors.name = 'Escribe un nombre de hasta 160 caracteres.';
  if (!sku.trim() || sku.trim().length > 80) errors.sku = 'Escribe un SKU de hasta 80 caracteres.';
  if (parseSalePrice(salePrice) === null) errors.salePrice = 'Escribe un precio de venta válido, con hasta 4 decimales.';
  return errors;
}

export function salePriceLabel(value) {
  if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) || Number(value) < 0) return 'Precio sin informar';
  return Number(value).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 4 });
}
