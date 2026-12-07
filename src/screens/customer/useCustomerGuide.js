import { useEffect, useRef, useState } from 'react';
import {
  createGuideRequest, getGuideRequest, confirmGuideRequest, cancelGuideRequest, newIdempotencyKey,
} from '../../services/guideService';
import { guideIsOpen, pollGuide } from '../devices/guideControl';

// Una sola solicitud activa. El destino se captura al iniciar: nunca depende de
// la tienda que pueda quedar seleccionada después.
export function useCustomerGuide(accessToken, branchId) {
  const [guide, setGuide] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(null);
  const lock = useRef(false);
  const mounted = useRef(true);
  const stop = useRef(() => {});

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; stop.current(); };
  }, []);

  function watch(target) {
    stop.current();
    stop.current = pollGuide({
      load: () => getGuideRequest({ accessToken, branchId: target.branchId, requestId: target.id }),
      onState: state => {
        if (!mounted.current) return;
        setGuide(value => ({ ...value, state }));
        setError(previous => previous === 'No pudimos actualizar la guía. Estamos intentando de nuevo.' ? '' : previous);
      },
      onError: () => {
        if (mounted.current) setError('No pudimos actualizar la guía. Estamos intentando de nuevo.');
      },
    });
  }

  async function start(product) {
    if (!accessToken || !branchId || lock.current || request.current) return;
    lock.current = true;
    const target = { branchId, product, key: newIdempotencyKey(), id: null };
    request.current = target;
    setGuide({ product, state: null });
    setBusy(true); setError('');
    await activate(target);
  }

  async function activate(target) {
    try {
      const state = await createGuideRequest({
        accessToken, branchId: target.branchId, productId: target.product.id, idempotencyKey: target.key,
      });
      target.id = state.id;
      if (!mounted.current) return;
      setGuide({ product: target.product, state });
      if (guideIsOpen(state)) watch(target);
    } catch (err) {
      if (!mounted.current) return;
      setError(err.status === 409
        ? 'La guía está ocupada. Espera unos segundos e intenta de nuevo.'
        : 'No pudimos confirmar el inicio de la guía. Puedes reintentar.');
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function retry() {
    if (lock.current || !request.current || request.current.id) return;
    lock.current = true;
    setBusy(true); setError('');
    await activate(request.current); // Misma clave ante una respuesta perdida.
  }

  async function finish(confirm = false) {
    const target = request.current;
    if (lock.current || !target) return;
    if (!target.id) { close(); return; }
    lock.current = true;
    stop.current();
    setBusy(true); setError('');
    try {
      const state = await (confirm ? confirmGuideRequest : cancelGuideRequest)({
        accessToken, branchId: target.branchId, requestId: target.id,
      });
      if (!mounted.current) return;
      setGuide(value => ({ ...value, state }));
      if (guideIsOpen(state)) watch(target);
    } catch {
      if (!mounted.current) return;
      setError('No pudimos confirmar el cierre. Intenta de nuevo; no des la luz por apagada.');
      watch(target);
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function close() {
    if (lock.current) return;
    if (guide?.state?.closing) return;
    if (request.current?.id && guideIsOpen(guide?.state)) { finish(false); return; }
    stop.current();
    request.current = null;
    setGuide(null); setError('');
  }

  return { guide, busy, error, start, retry, finish, close };
}
