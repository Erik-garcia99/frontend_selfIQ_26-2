export function linksForElements(links = [], elements = []) {
  const ids = new Set(elements.map(element => element.id));
  return links.filter(link => ids.has(link.element_id))
    .sort((a, b) => a.element_id.localeCompare(b.element_id));
}

export function associateMapShelf(links, elementId, shelfId) {
  if (shelfId && links.some(link => link.shelf_id === shelfId && link.element_id !== elementId))
    throw new Error('Ese estante ya está colocado en otra figura.');
  return [...links.filter(link => link.element_id !== elementId),
    ...(shelfId ? [{ element_id: elementId, shelf_id: shelfId }] : [])];
}
