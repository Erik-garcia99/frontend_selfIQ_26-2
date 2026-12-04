// Los nombres cambian; las rutas se conservan para no romper los flujos existentes.
export const STAFF_TABS = [
  ['home', 'Inicio'],
  ['panel', 'Tienda'],
  ['alerts', 'Alertas'],
  ['settings', 'Cuenta'],
];

export function staffBackLabel(label) {
  if (label === 'Panel') return 'Tienda';
  if (label === 'Ajustes') return 'Cuenta';
  return label;
}

export const storeReturnRoute = params => params?.back === 'home' ? 'home' : 'panel';
