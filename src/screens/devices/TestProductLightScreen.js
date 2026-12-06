import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useData, useDevices } from './DeviceUI';
import { Shell, Copy, ErrorNotice, LoadState, FieldCard, Primary, Info, Status } from './GuideUI';
import { guideStyles as G } from '../../theme/guide';
import { createGuideRequest, getGuideRequest, cancelGuideRequest, newIdempotencyKey } from '../../services/guideService';
import { guideIsOpen, ledStateLabel, guideControlError } from './guideControl';

export default function TestProductLightScreen({ go }) {
  const d = useDevices();
  const { accessToken } = useAuth();
  return <GuideControl key={`${d.branchId}:${accessToken}:${d.draft.controlNodeId || ''}`}
    go={go} branchId={d.branchId} accessToken={accessToken}
    nodeId={d.draft.controlNodeId} back={d.draft.controlBack || 'panel'} />;
}

export function GuideControl({ go, branchId, accessToken, nodeId, back }) {
  const associations = useData('listGuideAssociations');
  const [query, setQuery] = useState('');
  const [sessions, setSessions] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(true);
  const lock = useRef(false);
  const attempts = useRef({});
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  function update(productId, state) {
    setSessions(previous => ({ ...previous, [productId]: state }));
  }

  // Cada producto puede mantener su propia sesión LED. Las consultas se
  // serializan para no multiplicar peticiones simultáneas con varios LED.
  const openKey = Object.entries(sessions)
    .filter(([, state]) => guideIsOpen(state))
    .map(([productId, state]) => `${productId}:${state.id}`)
    .join('|');
  useEffect(() => {
    if (!openKey || busy) return undefined;
    const pending = openKey.split('|').map(item => {
      const split = item.indexOf(':');
      return { productId: item.slice(0, split), requestId: item.slice(split + 1) };
    });
    let stopped = false;
    let timer;
    let cursor = 0;
    async function tick() {
      if (stopped) return;
      const { productId, requestId } = pending[cursor % pending.length];
      cursor += 1;
      try {
        const state = await getGuideRequest({ branchId, requestId, accessToken });
        if (stopped) return;
        update(productId, state);
      } catch {
        if (stopped) return;
        setSessions(previous => ({ ...previous, [productId]: { ...previous[productId], light: 'unknown' } }));
        setError('No se pudo actualizar el estado. No des los LED por apagados; puedes solicitar OFF.');
      }
      if (!stopped) timer = setTimeout(tick, 1500);
    }
    tick();
    return () => { stopped = true; clearTimeout(timer); };
  }, [openKey, busy, branchId, accessToken]);

  const ready = !!branchId && !associations.loading && !associations.error;
  const term = query.trim().toLowerCase();
  const rows = (associations.data || []).filter(row =>
    (!nodeId || row.nodeId === nodeId) &&
    (!term || `${row.productName} ${row.sku || ''} ${row.shelfName || ''}`.toLowerCase().includes(term)));

  async function start(row) {
    if (lock.current || !ready || guideIsOpen(sessions[row.productId])) return;
    lock.current = true;
    setBusy(true); setError('');
    const keys = attempts.current;
    if (!keys[row.productId]) keys[row.productId] = newIdempotencyKey();
    try {
      const result = await createGuideRequest({
        branchId, productId: row.productId, accessToken, idempotencyKey: keys[row.productId],
      });
      if (!result?.id) throw new Error('El servidor no identificó la solicitud; no se confirmó el encendido.');
      if (!alive.current) return;
      delete keys[row.productId];
      update(row.productId, result);
      if (result.status === 'failed' || result.status === 'expired') {
        setError(result.reason === 'node_rejected'
          ? 'La guía rechazó el encendido. Comprueba que esta luz no esté ocupada.'
          : 'No se confirmó el encendido. Revisa el estado de la luz antes de reintentar.');
      }
    } catch (failure) {
      if (!alive.current) return;
      setError(guideControlError(failure));
      update(row.productId, { light: 'unknown' });
      if (failure?.status === 404) associations.reload();
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function stop(productId) {
    const requestId = sessions[productId]?.id;
    if (lock.current || !requestId || !guideIsOpen(sessions[productId])) return;
    lock.current = true;
    setBusy(true); setError('');
    try {
      const next = await cancelGuideRequest({ branchId, requestId, accessToken });
      if (alive.current) update(productId, next);
    } catch (failure) {
      if (!alive.current) return;
      setSessions(previous => ({ ...previous, [productId]: { ...previous[productId], light: 'unknown' } }));
      setError(`No se confirmó el apagado. ${guideControlError(failure)}`);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }

  return <Shell go={go} title="Control de LED" back={back} busy={busy}>
    <FieldCard label="Buscar producto o estante" value={query} onChangeText={setQuery} placeholder="Buscar…" />
    <LoadState state={associations}>
      {rows.map(row => {
        const state = sessions[row.productId];
        const open = guideIsOpen(state);
        const label = ledStateLabel(state).replace(/^ON$/, 'Encendido').replace(/^OFF$/, 'Apagado');
        const remaining = state?.remainingSeconds ?? state?.ttlSeconds;
        return <Info key={row.productId} title={row.productName}>
          <Copy>{`LED ${row.channel + 1} · ${row.shelfName || 'Sin estante'}`}</Copy>
          <Status label={`Estado: ${label}`} warning={!!state && (label === 'Desconocido' || !!state.closing)} />
          {open && Number.isFinite(remaining) ? <Copy>{`${remaining} s restantes`}</Copy> : null}
          <View style={G.actions}>
            <Primary accessibilityLabel={`ON · Encender LED ${row.channel + 1}`} disabled={!ready || busy || open} onPress={() => start(row)}>Encender</Primary>
            <Primary accessibilityLabel={`OFF · Apagar LED ${row.channel + 1}`} variant="light" disabled={busy || !open} onPress={() => stop(row.productId)}>Apagar</Primary>
          </View>
        </Info>;
      })}
      {!rows.length && <Info title={term ? 'Sin resultados' : 'Aún no hay productos con luz'} />}
    </LoadState>
    <Primary variant="light" disabled={busy || associations.loading} onPress={associations.reload}>Actualizar</Primary>
    <ErrorNotice message={error} />
  </Shell>;
}
