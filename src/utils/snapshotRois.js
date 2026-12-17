// Match Image's centered resizeMode="contain", including its empty margins.
export function snapshotImageRect(frame, image) {
  if (![frame?.width, frame?.height, image?.width, image?.height]
    .every(value => Number.isFinite(value) && value > 0)) return null;
  const scale = Math.min(frame.width / image.width, frame.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { x: (frame.width - width) / 2, y: (frame.height - height) / 2, width, height };
}

export function projectSnapshotRois(rois, frame, image) {
  const rect = snapshotImageRect(frame, image);
  if (!rect || !Array.isArray(rois)) return [];
  return rois.flatMap((roi, index) => {
    if (!roi) return [];
    const values = [roi.x ?? roi.bboxX, roi.y ?? roi.bboxY,
      roi.w ?? roi.bboxW, roi.h ?? roi.bboxH];
    if (values.some(value => value == null || value === '' || typeof value === 'boolean')) return [];
    const [x, y, w, h] = values.map(Number);
    if (![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 ||
      x >= 1 || y >= 1 || x + w > 1.000001 || y + h > 1.000001) return [];
    return [{
      id: roi.id ?? index,
      label: roi.name || `Zona ${index + 1}`,
      left: rect.x + x * rect.width,
      top: rect.y + y * rect.height,
      width: Math.min(w, 1 - x) * rect.width,
      height: Math.min(h, 1 - y) * rect.height,
    }];
  });
}
