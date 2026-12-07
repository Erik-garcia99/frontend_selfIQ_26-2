// Catálogo cerrado acordado con el backend (app/promotions.py). La pantalla no
// inventa tipos nuevos: si falta uno, se acuerda primero y se agrega allí.
export const PROMOTION_KINDS = [
  { value: 'descuento', label: 'Descuento', needs: ['promotion_price'] },
  { value: 'dos_por_uno', label: '2 × 1', needs: [] },
  { value: 'complementario', label: 'Producto complementario', needs: ['related_product_id'] },
  { value: 'lealtad', label: 'Puntos / lealtad', needs: [] },
  { value: 'regla_compra', label: 'Regla por compra', needs: ['min_quantity'] },
  { value: 'del_dia', label: 'Del día', needs: ['promotion_price'] },
  { value: 'otro', label: 'Otra', needs: [] },
];

export const STATUS_LABELS = {
  draft: 'Borrador',
  published: 'Publicada',
  cancelled: 'Cancelada',
};

// '' es la vista por defecto del servidor: publicadas y vigentes.
export const STATUS_FILTERS = [
  { value: '', label: 'Vigentes' },
  { value: 'draft', label: 'Borradores' },
  { value: 'published', label: 'Publicadas' },
  { value: 'cancelled', label: 'Canceladas' },
];

export const KIND_PLACEHOLDERS = {
  descuento: 'Ej. Hoy la leche entera tiene 10% de descuento.',
  dos_por_uno: 'Ej. Lleva dos y paga uno en jugos de 1 litro.',
  complementario: 'Ej. Al comprar café molido, lleva un filtro gratis.',
  lealtad: 'Ej. Junta puntos al comprar este producto.',
  regla_compra: 'Ej. Comprando 3 piezas de esta marca participas.',
  del_dia: 'Ej. Promoción del día mientras dure la existencia.',
  otro: 'Escribe las condiciones de la promoción.',
};

export function kindLabel(kind) {
  return PROMOTION_KINDS.find(item => item.value === kind)?.label || kind || 'Tipo sin definir';
}

export function kindNeeds(kind) {
  return PROMOTION_KINDS.find(item => item.value === kind)?.needs || [];
}

const pad = value => String(value).padStart(2, '0');

// Los campos del formulario trabajan en la hora del teléfono, igual que los
// filtros de Alertas. El ISO enviado conserva esa hora con su desfase explícito
// porque el backend rechaza fechas sin zona horaria.
export function toLocalInputs(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return { date: '', time: '' };
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

export function parseLocalDateTime(dateText, timeText) {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateText || '').trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(String(timeText || '').trim());
  if (!dateMatch || !timeMatch) return null;
  const [year, month, day] = dateMatch.slice(1).map(Number);
  const [hour, minute] = timeMatch.slice(1).map(Number);
  if (hour > 23 || minute > 59) return null;
  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  // Rechaza fechas imposibles como 2026-02-31, que Date corregiría en silencio.
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day
    || date.getHours() !== hour || date.getMinutes() !== minute) return null;
  return date;
}

export function toIsoWithOffset(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const absolute = Math.abs(offset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    + `T${pad(date.getHours())}:${pad(date.getMinutes())}:00`
    + `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}

export function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatRange(promotion) {
  return `${formatDateTime(promotion?.starts_at)} – ${formatDateTime(promotion?.ends_at)}`;
}

export function emptyPromotionForm() {
  const start = new Date();
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  const startInputs = toLocalInputs(start);
  const endInputs = toLocalInputs(end);
  return {
    mode: 'create',
    id: '',
    version: 0,
    productId: '',
    productName: '',
    productSku: '',
    kind: 'descuento',
    startDate: startInputs.date,
    startTime: startInputs.time,
    endDate: endInputs.date,
    endTime: endInputs.time,
    message: '',
    promotionPrice: '',
    relatedProductId: '',
    relatedProductName: '',
    minQuantity: '',
  };
}

export function formFromPromotion(promotion) {
  const start = toLocalInputs(promotion?.starts_at);
  const end = toLocalInputs(promotion?.ends_at);
  const conditions = promotion?.conditions || {};
  return {
    mode: 'edit',
    id: promotion?.id || '',
    version: Number(promotion?.version || 0),
    productId: promotion?.product_id || '',
    productName: promotion?.product_name || '',
    productSku: promotion?.product_sku || '',
    kind: promotion?.kind || 'otro',
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    message: promotion?.message || '',
    promotionPrice: conditions.promotion_price != null ? String(conditions.promotion_price) : '',
    relatedProductId: conditions.related_product_id ? String(conditions.related_product_id) : '',
    relatedProductName: '',
    minQuantity: conditions.min_quantity != null ? String(conditions.min_quantity) : '',
  };
}

export function validatePromotionForm(form) {
  const errors = {};
  if (!form?.productId) errors.product = 'Elige un producto.';
  if (!PROMOTION_KINDS.some(item => item.value === form?.kind)) errors.kind = 'Elige un tipo de promoción.';
  const starts = parseLocalDateTime(form?.startDate, form?.startTime);
  const ends = parseLocalDateTime(form?.endDate, form?.endTime);
  if (!starts) errors.starts = 'Escribe una fecha válida: AAAA-MM-DD y HH:MM.';
  if (!ends) errors.ends = 'Escribe una fecha válida: AAAA-MM-DD y HH:MM.';
  if (starts && ends && ends <= starts) errors.ends = 'La fecha de fin debe ser posterior a la de inicio.';
  const message = String(form?.message || '').trim();
  if (!message) errors.message = 'Escribe un mensaje breve para el cliente.';
  else if (message.length > 280) errors.message = 'El mensaje no puede pasar de 280 caracteres.';
  if (kindNeeds(form?.kind).includes('promotion_price') && form?.promotionPrice !== '') {
    const price = Number(form?.promotionPrice);
    if (Number.isNaN(price) || price <= 0) {
      errors.promotionPrice = 'Escribe un precio mayor a cero.';
    }
  }
  // El descuento sí necesita precio; «Del día» puede publicarse solo como aviso.
  if (form?.kind === 'descuento' && !form?.promotionPrice) {
    errors.promotionPrice = 'Escribe el precio promocional.';
  }
  if (kindNeeds(form?.kind).includes('min_quantity')) {
    const quantity = Number(form?.minQuantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      errors.minQuantity = 'Escribe una cantidad entera mayor a cero.';
    }
  }
  if (kindNeeds(form?.kind).includes('related_product_id') && !form?.relatedProductId) {
    errors.relatedProduct = 'Elige el producto complementario.';
  }
  return errors;
}

export function buildConditions(kind, form) {
  const conditions = {};
  const needs = kindNeeds(kind);
  if (needs.includes('promotion_price') && form?.promotionPrice !== '') {
    conditions.promotion_price = Number(form.promotionPrice);
  }
  if (needs.includes('related_product_id') && form?.relatedProductId) {
    conditions.related_product_id = form.relatedProductId;
  }
  if (needs.includes('min_quantity') && form?.minQuantity !== '') {
    conditions.min_quantity = Number(form.minQuantity);
  }
  return conditions;
}

export function buildPromotionPayload(form) {
  return {
    product_id: form.productId,
    kind: form.kind,
    starts_at: toIsoWithOffset(parseLocalDateTime(form.startDate, form.startTime)),
    ends_at: toIsoWithOffset(parseLocalDateTime(form.endDate, form.endTime)),
    message: String(form.message || '').trim(),
    conditions: buildConditions(form.kind, form),
  };
}

export function describeConditions(promotion) {
  const conditions = promotion?.conditions || {};
  const parts = [];
  if (conditions.promotion_price != null) parts.push(`Precio promocional: ${conditions.promotion_price}`);
  if (conditions.min_quantity != null) parts.push(`Cantidad mínima: ${conditions.min_quantity}`);
  if (conditions.related_product_id) parts.push('Incluye un producto complementario');
  return parts;
}
