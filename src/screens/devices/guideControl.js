export function guideIsOpen(state) {
  return !!state && ['pending', 'active'].includes(state.status);
}

export function ledStateLabel(state) {
  if (!state) return 'Sin consultar';
  if (state.closing) return 'Apagando…';
  if (state.light === 'on') return 'ON';
  if (state.light === 'off') return 'OFF';
  return 'Desconocido';
}

export function guideControlError(error) {
  if (error?.status === 401) return 'Tu sesión venció. Inicia sesión de nuevo.';
  if (error?.status === 403) return 'No tienes permiso para hacer este cambio.';
  if (error?.status === 404 && /^not found$/i.test(error.message || '')) return 'El control de luces no está disponible. Consulta con un administrador.';
  if (error?.status === 404) return 'No se encontró una luz asociada a este producto. Actualiza la lista.';
  if (error?.status === 409) return 'El LED está ocupado o la solicitud entra en conflicto. Espera a que termine la otra guía.';
  if (error?.status === 503 && error.message === 'guide_capabilities_missing') return 'La guía aún no confirmó sus canales. No se puede confirmar el encendido.';
  if (error?.status === 503) return 'La guía no está disponible. Comprueba su conexión.';
  return 'No se pudo confirmar la acción. Revisa la conexión e intenta de nuevo.';
}

// Un request por vez; cancelar descarta incluso una respuesta ya en vuelo.
export function pollGuide({ load, onState, onError, schedule = setTimeout, cancel = clearTimeout }) {
  let stopped = false;
  let timer;
  async function tick() {
    if (stopped) return;
    try {
      const state = await load();
      if (stopped) return;
      onState(state);
      if (!guideIsOpen(state)) return;
    } catch (error) {
      if (stopped) return;
      onError(error);
    }
    if (!stopped) timer = schedule(tick, 1500);
  }
  tick();
  return () => { stopped = true; cancel(timer); };
}
