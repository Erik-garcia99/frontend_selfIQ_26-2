import { resizeDraft } from './mapDraft.js';

export const MAX_MAP_ELEMENTS = 200;
export const MAP_RESIZE_CORNERS = [
  { id: 'nw', sx: -1, sy: -1 }, { id: 'ne', sx: 1, sy: -1 },
  { id: 'se', sx: 1, sy: 1 }, { id: 'sw', sx: -1, sy: 1 },
];
export const MAP_PALETTE = [
  { type: 'rectangle', kind: 'rectangle', label: 'Rectángulo' },
  { type: 'square', kind: 'rectangle', label: 'Cuadrado' },
  { type: 'ellipse', kind: 'ellipse', label: 'Óvalo' },
  { type: 'circle', kind: 'ellipse', label: 'Círculo' },
  { type: 'hexagon', kind: 'hexagon', label: 'Hexágono' },
  { type: 'wall', kind: 'wall', label: 'Pared' },
  { type: 'door', kind: 'door', label: 'Puerta sencilla' },
  { type: 'double_door', kind: 'double_door', label: 'Puerta doble' },
  { type: 'window', kind: 'window', label: 'Ventana' },
];

export function newMapElementId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  // Identidad gráfica, no un secreto ni un token de autorización.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const value = Math.floor(Math.random() * 16);
    return (char === 'x' ? value : (value & 3) | 8).toString(16);
  });
}

export function rectangleForMap(document, id = newMapElementId()) {
  return elementForMap(document, 'rectangle', null, id);
}

export function elementForMap(document, type, center = null, id = newMapElementId()) {
  if (document.elements.length >= MAX_MAP_ELEMENTS) throw new Error('Puedes colocar hasta 200 figuras.');
  const shape = MAP_PALETTE.find(item => item.type === type);
  if (!shape) throw new Error('Elige una figura de la paleta.');
  const thin = ['wall', 'window'].includes(type);
  let width = Math.max(1, document.width / 5);
  let height = Math.max(1, document.height / (thin ? 40 : 5));
  if (['square', 'circle'].includes(type)) width = height = Math.min(width, height);
  const element = { id, kind: shape.kind, label: `${shape.label} ${document.elements.length + 1}`,
    x: (document.width - width) / 2, y: (document.height - height) / 2,
    width, height, rotation: 0 };
  return center ? moveMapElement(document, element, center.x - width / 2, center.y - height / 2) : element;
}

export function elementBounds(element) {
  const angle = element.rotation * Math.PI / 180;
  const halfWidth = (Math.abs(Math.cos(angle)) * element.width + Math.abs(Math.sin(angle)) * element.height) / 2;
  const halfHeight = (Math.abs(Math.sin(angle)) * element.width + Math.abs(Math.cos(angle)) * element.height) / 2;
  const cx = element.x + element.width / 2, cy = element.y + element.height / 2;
  return { left: cx - halfWidth, right: cx + halfWidth,
    top: cy - halfHeight, bottom: cy + halfHeight, halfWidth, halfHeight };
}

function number(value, label, min, max, exclusive = false) {
  const text = String(value).trim().replace(',', '.');
  // El giro puede producir coordenadas muy próximas a cero que JavaScript
  // representa con exponente al mostrarlas en los campos de posición.
  if (typeof value !== 'number' && !(min < 0 ? /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i : /^\d+(\.\d+)?$/).test(text))
    throw new Error(`Revisa ${label}: escribe un número válido.`);
  const parsed = typeof value === 'number' ? value : Number(text);
  if (!Number.isFinite(parsed) || parsed < min || (exclusive ? parsed >= max : parsed > max))
    throw new Error(`Revisa ${label}: debe ser ${exclusive ? 'mayor o igual a 0 y menor que 360' : `entre ${min} y ${max}`}.`);
  return parsed;
}

export function editorDocument(document, fields, elements) {
  const area = resizeDraft(document, fields);
  if (elements.length > MAX_MAP_ELEMENTS) throw new Error('Puedes colocar hasta 200 figuras.');
  const normalized = elements.map(element => ({
    ...element, label: String(element.label || '').trim(),
    x: number(element.x, 'la posición horizontal', -10000, 10000),
    y: number(element.y, 'la posición vertical', -10000, 10000),
    width: number(element.width, 'el ancho de la figura', 1, 10000),
    height: number(element.height, 'el largo de la figura', 1, 10000),
    rotation: number(element.rotation ?? 0, 'el giro', 0, 360, true),
  }));
  for (const element of normalized) {
    if (element.label.length > 80) throw new Error('El nombre de cada figura admite hasta 80 caracteres.');
    const bounds = elementBounds(element);
    if (bounds.left < -1e-7 || bounds.top < -1e-7 || bounds.right > area.width + 1e-7 || bounds.bottom > area.height + 1e-7)
      throw new Error(`La figura "${element.label || 'Sin nombre'}" queda fuera del área. Revisa su posición, tamaño o giro, o amplía el área.`);
  }
  return { ...area, elements: normalized };
}

export function moveMapElement(document, element, x, y) {
  const { halfWidth, halfHeight } = elementBounds(element);
  // x/y representan la esquina ANTES del giro sobre el centro. Pueden ser
  // negativos aunque toda la figura dibujada esté dentro del área.
  const minX = halfWidth - element.width / 2;
  const minY = halfHeight - element.height / 2;
  const maxX = document.width - halfWidth - element.width / 2;
  const maxY = document.height - halfHeight - element.height / 2;
  return { ...element, x: Math.max(minX, Math.min(maxX, x)) || 0,
    y: Math.max(minY, Math.min(maxY, y)) || 0 };
}

export function duplicateMapElement(document, element, id = newMapElementId()) {
  if (document.elements.length >= MAX_MAP_ELEMENTS) throw new Error('Puedes colocar hasta 200 figuras.');
  const copy = { ...element, id, label: `${element.label || 'Figura'} (copia)`.slice(0, 80) };
  return moveMapElement(document, copy, element.x + document.width / 30, element.y + document.height / 30);
}

export function elementFits(document, element) {
  const bounds = elementBounds(element);
  return Number.isFinite(element.x) && Number.isFinite(element.y) && element.width >= 1 && element.height >= 1
    && bounds.left >= -1e-7 && bounds.top >= -1e-7
    && bounds.right <= document.width + 1e-7 && bounds.bottom <= document.height + 1e-7;
}

export function rotateMapElement(document, element, degrees) {
  if (!Number.isFinite(degrees)) return element;
  const rotated = { ...element, rotation: ((element.rotation + degrees) % 360 + 360) % 360 };
  if (!elementFits(document, rotated))
    throw new Error('No hay espacio para girar esta figura aquí. Muévela hacia el centro o amplía el área y vuelve a girarla.');
  return rotated;
}

// La esquina opuesta queda fija; el arrastre conserva proporción e inclinación.
export function resizeMapCorner(document, element, cornerId, dx, dy) {
  const corner = MAP_RESIZE_CORNERS.find(item => item.id === cornerId);
  if (!corner || !Number.isFinite(dx) || !Number.isFinite(dy)) return element;
  const { sx, sy } = corner;
  const angle = element.rotation * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const localX = dx * cos + dy * sin, localY = -dx * sin + dy * cos;
  const factor = 1 + (sx * element.width * localX + sy * element.height * localY)
    / (element.width ** 2 + element.height ** 2);
  const minimum = Math.max(1 / element.width, 1 / element.height);
  const target = Math.max(minimum, Math.min(10000 / element.width, 10000 / element.height, factor));
  const cx = element.x + element.width / 2, cy = element.y + element.height / 2;
  const at = fraction => {
    const scale = 1 + (target - 1) * fraction;
    const width = element.width * scale, height = element.height * scale;
    const offsetX = sx * (width - element.width) / 2, offsetY = sy * (height - element.height) / 2;
    return { ...element, width, height,
      x: cx + offsetX * cos - offsetY * sin - width / 2,
      y: cy + offsetX * sin + offsetY * cos - height / 2 };
  };
  if (elementFits(document, at(1))) return at(1);
  // Las restricciones son lineales en el factor. Buscar el último tamaño
  // válido evita recortar o mover el ancla al llegar al borde del área.
  let low = 0, high = 1;
  for (let index = 0; index < 40; index++) {
    const middle = (low + high) / 2;
    if (elementFits(document, at(middle))) low = middle;
    else high = middle;
  }
  return at(low);
}

export function editorHistory(present) {
  return { past: [], present, future: [], group: null };
}

export function changeEditor(history, present, group = null) {
  if (JSON.stringify(history.present) === JSON.stringify(present)) return history;
  return { past: group !== null && group === history.group ? history.past
    : [...history.past, history.present].slice(-60), present, future: [], group };
}

export function travelEditor(history, direction) {
  if (direction === 'undo' && history.past.length) return {
    past: history.past.slice(0, -1), present: history.past.at(-1),
    future: [history.present, ...history.future].slice(0, 60), group: null,
  };
  if (direction === 'redo' && history.future.length) return {
    past: [...history.past, history.present].slice(-60), present: history.future[0],
    future: history.future.slice(1), group: null,
  };
  return history;
}
