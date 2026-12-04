// Modelo puro del indicador de alertas nuevas. Sin React ni React Native:
// se prueba con node --test y se reutiliza desde el hook de polling.

const MAX_REMEMBERED = 200;

export function trackNewAlerts(seen, items) {
  const known = new Set(seen || []);
  const active = (items || []).map(item => item.id);
  const count = active.filter(id => !known.has(id)).length;
  // Se recuerdan las activas; el tope evita crecer sin límite con episodios
  // cerrados en sucesivas sesiones.
  const ids = [...new Set([...active, ...known])].slice(0, MAX_REMEMBERED);
  return { ids, count };
}

export function badgeLabel(count) {
  if (!count) return '';
  return count > 9 ? '9+' : String(count);
}
