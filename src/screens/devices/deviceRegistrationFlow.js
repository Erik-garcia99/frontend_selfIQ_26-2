// R10: un solo proceso, sin navegación entre estados técnicos.
export const registrationTypes = ['camera', 'guide', 'occupancy', 'environment'];
export const cameraShelfAvailable = (shelf, deviceId) => Boolean(shelf?.id)
  && Number(shelf.productCount) > 0 && (!shelf.cameraNodeId || shelf.cameraNodeId === deviceId);
export const registrationRoute = type => ({
  camera: 'camera-detail', guide: 'guide', occupancy: 'aforo-detail', environment: 'aforo-detail',
}[type] || 'registered-devices');

export function createRegistrationFlow({ request, onChange, schedule = setTimeout, cancel = clearTimeout }) {
  let state = { phase: 'ready', devices: [], discovery: null, device: null, result: null, registered: null, shelf: null, error: '' };
  let alive = true, generation = 0, timer, gateway, pending = false, cancelStart = false;
  const publish = patch => {
    state = { ...state, ...patch };
    if (alive) onChange(state);
  };
  const clear = () => { cancel(timer); timer = undefined; };
  async function close(id) {
    try {
      const value = await request('stopDiscovery', { discoveryId: id });
      if (value?.id !== id || value.status !== 'stopped') throw new Error('unconfirmed');
    } catch (error) {
      // El servidor ya no conserva esta sesión: no existe búsqueda que cerrar.
      if (error?.status !== 404) throw error;
    }
  }
  async function poll(version) {
    try {
      const value = await request('getDiscovery', { discoveryId: state.discovery.id, gatewayId: gateway.id });
      if (!alive || version !== generation) return;
      if (value?.id !== state.discovery.id || !Array.isArray(value.devices)
        || value.devices.some(device => !device?.id)
        || !['searching', 'completed'].includes(value.status)) throw new Error('invalid_discovery');
      publish({ discovery: value, devices: value.devices, phase: value.status === 'completed' ? 'results' : 'searching', error: '' });
      if (value.status === 'searching') timer = schedule(() => poll(version), 2000);
    } catch {
      if (alive && version === generation) publish({ phase: 'search-error', error: 'No pudimos consultar la búsqueda. Revisa la conexión e intenta de nuevo.' });
    }
  }
  async function start(chosen) {
    if (!alive || pending || state.discovery || !chosen?.id || chosen.online === false) return;
    pending = true; gateway = chosen; cancelStart = false;
    const version = ++generation;
    publish({ phase: 'starting', devices: [], device: null, result: null, error: '' });
    try {
      const value = await request('startDiscovery', { gatewayId: chosen.id });
      if (!value?.id) throw new Error('unconfirmed');
      if (!alive || version !== generation) {
        await close(value.id).catch(() => {});
        return;
      }
      publish({ discovery: value, phase: 'searching' });
      if (cancelStart) {
        pending = false;
        await stop();
        return;
      }
      // No solapar consultas: la próxima se programa al terminar la anterior.
      void poll(version);
    } catch {
      if (alive && version === generation) publish({ phase: 'ready', error: 'No pudimos iniciar la búsqueda. Comprueba que el equipo principal esté encendido e intenta de nuevo.' });
    } finally { pending = false; }
  }
  async function stop() {
    if (alive && pending && state.phase === 'starting') {
      cancelStart = true;
      publish({ phase: 'stopping', error: '' });
      return false;
    }
    if (!alive || pending || !state.discovery) return false;
    pending = true; ++generation; clear();
    const id = state.discovery.id;
    publish({ phase: 'stopping', error: '' });
    try {
      await close(id);
      if (!alive) return false;
      publish({ phase: 'ready', discovery: null, devices: [], device: null, error: '' });
      return true;
    } catch {
      if (alive) publish({ phase: 'search-error', error: 'No pudimos confirmar que la búsqueda se detuvo. Intenta detenerla de nuevo.' });
      return false;
    } finally { pending = false; }
  }
  return {
    snapshot: () => state,
    start,
    stop,
    async restart(chosen) {
      if (pending || !alive) return;
      if (state.discovery && !await stop()) return;
      return start(chosen);
    },
    retry() {
      if (!alive || pending || !state.discovery || state.phase !== 'search-error') return;
      const version = ++generation; clear();
      publish({ phase: 'searching', error: '' });
      void poll(version);
    },
    choose(device) {
      if (pending || state.phase !== 'results' || !registrationTypes.includes(device?.type)
        || !state.devices.some(row => row.id === device.id)) return;
      publish({ phase: 'form', device, registered: null, shelf: null, error: '' });
    },
    back() {
      if (!pending && !state.registered && state.phase === 'form') publish({ phase: 'results', device: null, error: '' });
    },
    async register({ name, shelf }) {
      if (!alive || pending || state.phase !== 'form' || !name.trim()) return;
      if (state.device.type === 'camera' && !cameraShelfAvailable(shelf, state.device.id)) return;
      pending = true;
      const device = state.device;
      publish({ phase: 'saving', error: '' });
      try {
        let value = state.registered;
        if (!value) {
          value = await request('registerDevice', {
            discoveryId: state.discovery.id, gatewayId: gateway.id, deviceId: device.id,
            name: name.trim(),
          });
          if (value?.id !== device.id || value.type !== device.type) throw new Error('unconfirmed');
          if (!alive) return;
          publish({ registered: value });
        }
        if (device.type === 'camera') {
          // Reconciliar un PUT cuya respuesta pudo perderse antes de repetirlo.
          const current = await request('getDeviceShelf', { deviceId: device.id });
          if (!alive) return;
          if (current?.id && current.id !== shelf.id) throw new Error('another_shelf');
          const linked = current?.id === shelf.id ? current
            : await request('linkShelf', { deviceId: device.id, shelfId: shelf.id });
          if (!alive) return;
          if (linked?.id !== shelf.id || linked.cameraNodeId !== device.id) throw new Error('unconfirmed_shelf');
          publish({ shelf: linked });
        }
        if (alive) publish({ phase: 'saved', result: value });
      } catch (failure) {
        if (alive) publish({ phase: 'form', error: state.registered
          ? failure?.status === 409 || failure?.message === 'another_shelf'
            ? 'La cámara ya está agregada, pero el estante no está disponible. Actualiza la lista o revisa la cámara.'
            : 'La cámara ya está agregada. Falta confirmar su estante; puedes reintentar sin registrarla otra vez.'
          : 'No pudimos confirmar el registro. Conservamos tus datos para reintentar. También puedes revisar Equipos antes de repetirlo.' });
      } finally { pending = false; }
    },
    dispose() {
      alive = false; ++generation; clear();
      // Protección al desmontar; si la red falla, sigue vigente el plazo del servidor.
      if (state.discovery && state.phase !== 'stopping') void close(state.discovery.id).catch(() => {});
    },
  };
}
