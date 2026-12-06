export const notificationLabels = [
  ['lowStock', 'Productos con nivel bajo'],
  ['capacity', 'Límite de aforo'],
  ['temperature', 'Temperatura fuera de rango'],
  ['offline', 'Equipos sin conexión'],
];
export const preferenceKeys = [...notificationLabels.map(([key]) => key), 'sound'];
export const validPreferences = value => Boolean(value)
  && preferenceKeys.every(key => typeof value[key] === 'boolean');
export const preferencesChanged = (value, saved) => validPreferences(value) && validPreferences(saved)
  && preferenceKeys.some(key => value[key] !== saved[key]);

export function passwordErrors(form) {
  const errors = {};
  if (!form.current) errors.current = 'Escribe tu contraseña actual.';
  if (form.next.length < 8) errors.next = 'Usa al menos 8 caracteres.';
  else if (form.next === form.current) errors.next = 'Elige una contraseña distinta de la actual.';
  if (!form.confirmation) errors.confirmation = 'Repite la nueva contraseña.';
  else if (form.next !== form.confirmation) errors.confirmation = 'Las contraseñas no coinciden.';
  return errors;
}

export function accountActionError(failure, fallback) {
  const status = Number(failure?.status);
  if (status === 401) return 'Tu sesión terminó. Vuelve a iniciar sesión.';
  if (status === 403) return 'Tu cuenta no tiene permiso para hacer este cambio.';
  if (status === 429) return 'Se hicieron demasiados intentos. Espera un momento y vuelve a probar.';
  return fallback;
}
