import { MAP_RESIZE_CORNERS } from './mapEditor.js';

// Cámara del visor en píxeles de pantalla. Nunca modifica la geometría guardada.
export const MAX_MAP_ZOOM = 8;
export const MAP_PADDING = 16;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function mapTransform(document, viewport, camera = { zoom: 1, x: 0, y: 0 }) {
  const width = Math.max(1, viewport.width);
  const height = Math.max(1, viewport.height);
  const fit = Math.min(Math.max(1, width - MAP_PADDING * 2) / document.width,
    Math.max(1, height - MAP_PADDING * 2) / document.height);
  const zoom = clamp(camera.zoom, 1, MAX_MAP_ZOOM);
  const scale = fit * zoom;
  const limitX = Math.max(0, (document.width * scale - width + MAP_PADDING * 2) / 2);
  const limitY = Math.max(0, (document.height * scale - height + MAP_PADDING * 2) / 2);
  const x = clamp(camera.x, -limitX, limitX) || 0;
  const y = clamp(camera.y, -limitY, limitY) || 0;
  return { scale, zoom, x, y,
    left: (width - document.width * scale) / 2 + x,
    top: (height - document.height * scale) / 2 + y };
}

export function boundCamera(document, viewport, camera) {
  const { zoom, x, y } = mapTransform(document, viewport, camera);
  return { zoom, x, y };
}

export function zoomMap(document, viewport, camera, factor,
  anchor = { x: viewport.width / 2, y: viewport.height / 2 }) {
  const before = mapTransform(document, viewport, camera);
  const zoom = clamp(before.zoom * factor, 1, MAX_MAP_ZOOM);
  const ratio = zoom / before.zoom;
  return boundCamera(document, viewport, {
    zoom,
    x: before.x * ratio + (viewport.width / 2 - anchor.x) * (ratio - 1),
    y: before.y * ratio + (viewport.height / 2 - anchor.y) * (ratio - 1),
  });
}

export function mapPoint(document, viewport, camera, point) {
  const transform = mapTransform(document, viewport, camera);
  return { x: (point.x - transform.left) / transform.scale,
    y: (point.y - transform.top) / transform.scale };
}

export function pickMapElement(document, viewport, camera, point) {
  const local = mapPoint(document, viewport, camera, point);
  const { scale } = mapTransform(document, viewport, camera);
  // 44 px de lado como mínimo; la lista permite seleccionar figuras diminutas
  // o superpuestas sin depender de precisión en el dibujo.
  for (const element of [...document.elements].reverse()) {
    const angle = -element.rotation * Math.PI / 180 || 0;
    const dx = local.x - element.x - element.width / 2;
    const dy = local.y - element.y - element.height / 2;
    const x = dx * Math.cos(angle) - dy * Math.sin(angle);
    const y = dx * Math.sin(angle) + dy * Math.cos(angle);
    if (Math.abs(x) <= Math.max(element.width / 2, 22 / scale)
        && Math.abs(y) <= Math.max(element.height / 2, 22 / scale)) return element.id;
  }
  return null;
}

export function mapResizeHandles(document, viewport, camera, selectedId) {
  const element = document.elements.find(item => item.id === selectedId);
  if (!element) return [];
  const { scale, left, top } = mapTransform(document, viewport, camera);
  const cx = left + (element.x + element.width / 2) * scale;
  const cy = top + (element.y + element.height / 2) * scale;
  const angle = (element.rotation || 0) * Math.PI / 180;
  const w = element.width * scale / 2, h = element.height * scale / 2;
  return MAP_RESIZE_CORNERS.map(({ id, sx, sy }) => {
    const rotate = (x, y) => ({ x: cx + x * Math.cos(angle) - y * Math.sin(angle),
      y: cy + x * Math.sin(angle) + y * Math.cos(angle) });
    const corner = rotate(sx * w, sy * h);
    // Separar los controles de figuras pequeñas deja libre el centro para
    // moverlas. Los trazos unen cada control con su esquina real.
    const handle = rotate(sx * Math.max(32, w), sy * Math.max(32, h));
    return { id, corner, x: clamp(handle.x, 12, viewport.width - 12),
      y: clamp(handle.y, 12, viewport.height - 12) };
  });
}

// Controles del editor simplificado, en coordenadas de pantalla y con blancos
// táctiles separados. Los identificadores de resize siguen siendo esquinas
// reales de la figura, incluso cuando está girada.
export function mapFigureHandles(document, viewport, camera, selectedId) {
  const corners = mapResizeHandles(document, viewport, camera, selectedId);
  if (!corners.length || viewport.width < 112 || viewport.height < 112) return [];
  const sorted = [...corners].sort((a, b) => a.corner.y - b.corner.y || a.corner.x - b.corner.x);
  const bottom = sorted.slice(2).sort((a, b) => a.corner.x - b.corner.x);
  const top = sorted.slice(0, 2).sort((a, b) => a.corner.x - b.corner.x);
  const minX = Math.min(...corners.map(handle => handle.corner.x)), maxX = Math.max(...corners.map(handle => handle.corner.x));
  const minY = Math.min(...corners.map(handle => handle.corner.y)), maxY = Math.max(...corners.map(handle => handle.corner.y));
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const left = clamp(Math.min(minX, cx - 32), 24, viewport.width - 88);
  const right = clamp(Math.max(maxX, cx + 32), left + 64, viewport.width - 24);
  const upper = clamp(Math.min(minY, cy - 32), 24, viewport.height - 88);
  const lower = clamp(Math.max(maxY, cy + 32), upper + 64, viewport.height - 24);
  return [
    { ...top[0], action: 'remove', x: left, y: upper },
    { ...top[1], action: 'duplicate', x: right, y: upper },
    { ...bottom[0], action: 'resize', x: left, y: lower },
    { ...bottom[1], action: 'resize', x: right, y: lower },
  ];
}

export function pickMapResizeHandle(document, viewport, camera, selectedId, point, cornerActions = false) {
  const handles = (cornerActions ? mapFigureHandles(document, viewport, camera, selectedId).filter(handle => handle.action === 'resize')
    : mapResizeHandles(document, viewport, camera, selectedId))
    .map(handle => ({ ...handle, distance: Math.hypot(point.x - handle.x, point.y - handle.y) }))
    .sort((a, b) => a.distance - b.distance);
  return handles[0]?.distance <= (cornerActions ? 24 : 22) ? handles[0].id : null;
}

export function touchFrame(touches) {
  const points = touches.slice(0, 2);
  if (!points.length) return null;
  const center = {
    x: points.reduce((sum, point) => sum + point.locationX, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.locationY, 0) / points.length,
  };
  const distance = points.length === 2
    ? Math.hypot(points[1].locationX - points[0].locationX, points[1].locationY - points[0].locationY)
    : 0;
  return { count: points.length, center, distance };
}

export const mapKindLabels = {
  rectangle: 'Rectángulo', ellipse: 'Círculo u óvalo', hexagon: 'Hexágono',
  wall: 'Pared', door: 'Puerta', double_door: 'Puerta doble', window: 'Ventana',
};

export const mapElementLabel = element => element.label || mapKindLabels[element.kind] || 'Figura';
