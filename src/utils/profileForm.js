import { isEmail } from './validation.js';

export const profileValues = user => ({
  first_name: user?.first_name || '',
  last_name: user?.last_name || '',
  email: user?.email || '',
  phone_number: user?.phone_number || '',
});

export function validateProfile(form) {
  const errors = {};
  if (!form.first_name.trim()) errors.first_name = 'Escribe tu nombre.';
  if (!form.last_name.trim()) errors.last_name = 'Escribe tus apellidos.';
  if (!isEmail(form.email)) errors.email = 'Escribe un correo válido.';
  return errors;
}

export const profilePayload = form => ({
  first_name: form.first_name.trim(),
  last_name: form.last_name.trim(),
  email: form.email.trim().toLowerCase(),
  phone_number: form.phone_number.trim() || null,
});

// No mostrar mensajes internos del servidor ni detalles de otros clientes.
export function profileSaveError(failure) {
  const status = Number(failure?.status || 0);
  if (status === 409) return 'Ese correo ya está en uso. Prueba con otro.';
  if (status === 400 || status === 422) return 'Revisa tus datos e intenta guardarlos de nuevo.';
  if (status === 401) return 'Tu sesión terminó. Vuelve a entrar.';
  if (status === 403) return 'No tienes permiso para cambiar estos datos.';
  return 'No pudimos guardar los cambios. Intenta de nuevo.';
}
