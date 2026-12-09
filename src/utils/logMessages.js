// Textos visibles del historial de cambios. Los tipos de evento del backend
// son identificadores técnicos; aquí se traducen los conocidos y, si aparece
// uno nuevo, se muestra en palabras sin ocultar que no tiene traducción.

export const CATEGORY_LABEL = {
  configuration: 'Cambios', alert: 'Avisos', security: 'Seguridad',
  access: 'Accesos', error: 'Errores',
};

export const SEVERITY_LABEL = { info: 'Información', warning: 'Atención', critical: 'Crítico' };

const EVENT_LABEL = {
  'map.draft_saved': 'Se guardó un borrador del mapa',
  'map.published': 'Se publicó el mapa',
  'promotion.created': 'Se creó una promoción',
  'promotion.updated': 'Se actualizó una promoción',
  'promotion.published': 'Se publicó una promoción',
  'promotion.cancelled': 'Se canceló una promoción',
  'device.updated': 'Se actualizó un equipo',
  'product.created': 'Se agregó un producto',
  'product.updated': 'Se actualizó un producto',
  'camera.linked': 'Se vinculó una cámara',
  'light.added': 'Se agregó una luz',
  'light.updated': 'Se actualizó una luz',
  'light.tested': 'Se probó una luz',
  'camera.moved': 'Se movió una cámara',
  'light.moved': 'Se movió una luz',
  'shelf.created': 'Se creó un estante',
  'shelf.deleted': 'Se eliminó un estante',
  'shelf.product_added': 'Se agregó un producto a un estante',
  'shelf.product_removed': 'Se retiró un producto de un estante',
  'guide.product_assigned': 'Se asignó un producto a la guía',
  'guide.product_unassigned': 'Se retiró un producto de la guía',
  'employee.created': 'Se creó una cuenta de empleado',
  'employee.updated': 'Se actualizó un empleado',
  'employee.deactivated': 'Se dio de baja un empleado',
  'employee.password.reset': 'Se cambió la contraseña de un empleado',
  'customer.created': 'Se creó una cuenta de cliente',
  'customer.updated': 'Se actualizó un cliente',
  'customer.deactivated': 'Se dio de baja un cliente',
  'supplier.created': 'Se agregó un proveedor',
  'supplier.updated': 'Se actualizó un proveedor',
  'supplier.deactivated': 'Se dio de baja un proveedor',
  'supplier.products.updated': 'Se actualizaron los productos de un proveedor',
  'branch.updated': 'Se actualizó la información de la tienda',
  'alert.opened': 'Se abrió un aviso',
  'alert.recovered': 'Un aviso volvió a la normalidad',
  'alert.acknowledged': 'Se marcó un aviso como visto',
  'pos.seller.granted': 'Se dio permiso de venta',
  'pos.seller.revoked': 'Se retiró el permiso de venta',
};

const clean = (value) => String(value ?? '').trim();

export function eventLabel(eventType) {
  const key = clean(eventType);
  if (!key) return '';
  if (EVENT_LABEL[key]) return EVENT_LABEL[key];
  // Evento nuevo: se muestran sus palabras separadas, nunca un guion bajo
  // crudo. Es preferible un texto honesto e incompleto a inventar su sentido.
  return key.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function logTitle(item) {
  return clean(item?.message) || eventLabel(item?.event_type)
    || CATEGORY_LABEL[item?.category] || 'Cambio registrado';
}
