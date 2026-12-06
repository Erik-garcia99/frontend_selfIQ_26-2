import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { useDevices } from './DeviceUI';
import { CameraPage as Shell, CameraAction as Primary, CameraNotice as Info, CameraError as ErrorNotice, CameraLink as NavRow } from './CameraUI';
import { useAuth } from '../../context/AuthContext';
import { deviceAdapter } from '../../services/deviceAdapter';
import { calibrationService } from '../../services/calibrationService.js';
import { newClientId, nextAction, sessionProgressText, kindLabel, calibrationErrorText } from '../../utils/calibration.js';
import { homeTokens as T } from '../../theme/home';
import { cameraSetupStyles as styles } from '../../theme/cameraSetup';

function friendlyError(failure, fallback) {
  return (calibrationErrorText(failure) || fallback).replace(/gateway/gi, 'equipo principal');
}

export default function CalibrationScreen({ go }) {
  const d = useDevices();
  const { accessToken } = useAuth();
  const device = d.device;
  const branchId = d.branchId;
  const deviceId = device?.id;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [shelf, setShelf] = useState(null);
  const [zones, setZones] = useState([]);
  const [selectedId, setSelectedId] = useState(d.zone?.id || null);
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  // Cancelar descarta el borrador: pedimos un segundo toque para no abortar
  // una calibración por accidente al buscar el botón de guardar.
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [images, setImages] = useState({});
  const [restoredZone, setRestoredZone] = useState(null);
  const [restoreError, setRestoreError] = useState('');
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const operationBusy = useRef(false);

  const load = useCallback(async () => {
    if (!branchId || !deviceId) return;
    setLoading(true);
    setError('');
    try {
      const shelfValue = await deviceAdapter.getDeviceShelf({ branchId, deviceId, accessToken });
      setShelf(shelfValue);
      if (!shelfValue) return;
      const roiData = await deviceAdapter.listRois({ branchId, shelfId: shelfValue.id, accessToken });
      const loadedZones = (roiData?.rois || []).map((roi) => ({
        id: roi.id,
        name: roi.name || '',
        productId: roi.productId ?? roi.product_id ?? null,
        productName: roi.product_name ?? null,
        productSku: roi.product_sku ?? null,
      }));
      setZones(loadedZones);
      setSelectedId(previous => loadedZones.some(zone => zone.id === previous) ? previous : loadedZones.length === 1 ? loadedZones[0].id : null);
    } catch (failure) {
      setError(friendlyError(failure, 'No pudimos cargar las zonas de esta cámara.'));
    } finally {
      setLoading(false);
    }
  }, [branchId, deviceId, accessToken]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (!branchId || !selectedId || !accessToken) return;
    let cancelled = false;
    (async () => {
      try {
        const { items } = await calibrationService.listSessions({ branchId, roiId: selectedId, accessToken, limit: 5 });
        const open = (items || []).find((s) => ['draft', 'empty_ready', 'pair_ready', 'committing', 'cancel_pending'].includes(s.state));
        if (!cancelled && open) {
          const full = await calibrationService.getSession({ branchId, roiId: selectedId, calibrationId: open.id, accessToken });
          if (!cancelled) setSession(full);
        }
        if (!cancelled) { setRestoreError(''); setRestoredZone(selectedId); }
      } catch (_e) {
        if (!cancelled) setRestoreError('No pudimos consultar la preparación anterior. Intenta de nuevo.');
      }
    })();
    return () => { cancelled = true; };
  }, [branchId, selectedId, accessToken, restoreAttempt]);

  const selected = zones.find((zone) => zone.id === selectedId) || null;
  const action = nextAction(session);

  useEffect(() => {
    if (!session?.references?.length || !branchId || !accessToken) return;
    let cancelled = false;
    (async () => {
      const next = {};
      for (const ref of session.references) {
        if (!ref.imageId || images[ref.captureId]) continue;
        try {
          const img = await calibrationService.fetchImage({ branchId, snapshotId: ref.imageId, accessToken });
          if (!cancelled) next[ref.captureId] = img.uri;
      } catch (_e) { /* ignore */ }
      }
      if (!cancelled && Object.keys(next).length) setImages((prev) => ({ ...prev, ...next }));
    })();
    return () => { cancelled = true; };
  }, [session, branchId, accessToken, images]);

  const refreshSession = useCallback(async (calibrationId) => {
    if (!branchId || !selectedId || !calibrationId) return;
    const next = await calibrationService.getSession({ branchId, roiId: selectedId, calibrationId, accessToken });
    setSession(next);
    setStatus(sessionProgressText(next));
    return next;
  }, [branchId, selectedId, accessToken]);

  // También reanuda la consulta al volver a una sesión pendiente. Un 202 no
  // significa que la cámara ya guardó/canceló la calibración.
  useEffect(() => {
    if (!session?.id || !action.startsWith('wait_')) return;
    const calibrationId = session.id;
    let cancelled = false;
    let inFlight = false;
    const timer = setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const next = await calibrationService.getSession({ branchId, roiId: selectedId, calibrationId, accessToken });
        if (!cancelled) {
          setSession(next);
          setStatus(sessionProgressText(next));
        }
      } catch (_e) { /* ignore transient */ }
      finally { inFlight = false; }
    }, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [session?.id, action, branchId, selectedId, accessToken]);

  const createSession = async (captureEmpty = false) => {
    if (!selected || restoredZone !== selected.id || operationBusy.current) return;
    operationBusy.current = true;
    setBusy(true); setError(''); setStatus('Creando sesión…');
    try {
      const s = await calibrationService.createSession({ branchId, roiId: selected.id, accessToken, idempotencyKey: newClientId() });
      setSession(s);
      setConfirmCancel(false);
      setStatus('');
      if (captureEmpty) {
        await calibrationService.capture({ branchId, roiId: selected.id, calibrationId: s.id, kind: 'empty', captureId: newClientId(), sessionVersion: s.sessionVersion, accessToken, idempotencyKey: newClientId() });
        await refreshSession(s.id);
      }
    } catch (failure) {
      setError(friendlyError(failure, 'No pudimos iniciar la calibración.'));
    } finally { operationBusy.current = false; setBusy(false); }
  };

  const capture = async (kind) => {
    if (!session || operationBusy.current) return;
    operationBusy.current = true;
    setBusy(true); setError(''); setStatus(`Solicitando captura ${kindLabel(kind)}…`);
    try {
      await calibrationService.capture({ branchId, roiId: selected.id, calibrationId: session.id, kind, captureId: newClientId(), sessionVersion: session.sessionVersion, accessToken, idempotencyKey: newClientId() });
      await refreshSession(session.id);
    } catch (failure) {
      setError(friendlyError(failure, 'No pudimos solicitar la captura.'));
    } finally { operationBusy.current = false; setBusy(false); }
  };

  const commit = async () => {
    if (!session || operationBusy.current) return;
    const refs = {};
    const lastOf = (kind) => (session.references || []).filter((r) => r.kind === kind).slice(-1)[0];
    const emptyRef = lastOf('empty');
    const fullRef = lastOf('full');
    if (!emptyRef?.captureId || !fullRef?.captureId) {
      setError('Faltan las dos referencias.'); return;
    }
    refs.empty = { captureId: emptyRef.captureId };
    refs.full = { captureId: fullRef.captureId };
    operationBusy.current = true;
    setBusy(true); setError(''); setStatus('Confirmando calibración…');
    try {
      await calibrationService.commit({ branchId, roiId: selected.id, calibrationId: session.id, sessionVersion: session.sessionVersion, references: refs, accessToken, idempotencyKey: newClientId() });
      await refreshSession(session.id);
    } catch (failure) {
      setError(friendlyError(failure, 'No pudimos confirmar la calibración.'));
    } finally { operationBusy.current = false; setBusy(false); }
  };

  const cancel = async () => {
    if (!session || operationBusy.current) return;
    operationBusy.current = true;
    setBusy(true); setError(''); setStatus('Cancelando…');
    try {
      await calibrationService.cancel({ branchId, roiId: selected.id, calibrationId: session.id, sessionVersion: session.sessionVersion, accessToken, idempotencyKey: newClientId() });
      await refreshSession(session.id);
    } catch (failure) {
      setError(friendlyError(failure, 'No pudimos cancelar.'));
    } finally { operationBusy.current = false; setBusy(false); setConfirmCancel(false); }
  };

  const onCancelPress = () => {
    if (busy) return;
    if (!confirmCancel) { setConfirmCancel(true); return; }
    cancel();
  };

  const locked = busy || ['draft', 'empty_ready', 'pair_ready', 'committing', 'cancel_pending'].includes(session?.state);
  return <Shell go={go} title="Preparar zona" subtitle={shelf?.name} back="camera-detail" busy={busy}>
    {!deviceId || !branchId ? <Info title="Selecciona una cámara" /> : loading ?
      <View style={styles.center}><ActivityIndicator color={T.primary} /><Text style={styles.muted}>Cargando zonas…</Text></View> :
      error && zones.length === 0 ? <><ErrorNotice message={error} /><Primary onPress={load}>Reintentar</Primary></> :
      !shelf || zones.length === 0 ? <>
        <Info title="Primero marca una zona" />
        <Primary onPress={() => { d.selectDevice(device); go('shelf-zones'); }}>Configurar zonas</Primary>
      </> : <>
        {zones.length > 1 ? <View style={styles.zoneList}>
          {zones.map(zone => <Pressable key={zone.id} accessibilityRole="button"
            accessibilityLabel={`Preparar ${zone.productName || zone.name || 'zona'}`}
            accessibilityState={{ selected: zone.id === selectedId, disabled: locked }}
            disabled={locked} onPress={() => {
              if (zone.id === selectedId) return;
              setSelectedId(zone.id); setSession(null); setRestoredZone(null); setRestoreError(''); setConfirmCancel(false); setError(''); setStatus('');
            }} style={[styles.zoneRow, zone.id === selectedId && styles.zoneRowActive]}>
            <Text style={styles.zoneName}>{zone.productName || zone.name || 'Zona sin producto'}</Text>
          </Pressable>)}
        </View> : <Text style={styles.zoneName}>{selected?.productName || selected?.name}</Text>}
        <ErrorNotice message={error} />
        {selected && restoredZone !== selectedId ? restoreError ? <>
          <ErrorNotice message={restoreError} /><Primary onPress={() => setRestoreAttempt(v => v + 1)}>Reintentar</Primary>
        </> : <Text style={styles.muted}>Consultando preparación…</Text> : null}
        {selected && restoredZone === selectedId && !session ? <>
          <Text style={styles.muted}>Vacía esta zona y retira las manos. Mantén la cámara fija.</Text>
          <Primary onPress={() => createSession(true)} loading={busy} loadingLabel="Tomando foto…">Tomar foto de zona vacía</Primary>
        </> : null}
        {session ? <View style={styles.panel}>
          {action === 'capture_empty' || action === 'capture_full' ? <>
            <Text style={styles.panelTitle}>{action === 'capture_empty' ? '1. Vacía la zona' : '2. Abastece la zona'}</Text>
            <Text style={styles.muted}>Retira las manos antes de tomar la foto.</Text>
            <Primary onPress={() => capture(action === 'capture_empty' ? 'empty' : 'full')} loading={busy} loadingLabel="Tomando foto…">Tomar foto</Primary>
          </> : null}
          {action.startsWith('wait_') ? <View style={styles.center}>
            <ActivityIndicator color={T.primary} />
            <Text style={styles.muted}>{action === 'wait_capture' ? 'Esperando la foto…' : action === 'wait_cancel' ? 'Esperando confirmación de cancelación…' : 'Esperando confirmación de guardado…'}</Text>
          </View> : null}
          {action === 'review_commit' ? <>
            <Text style={styles.panelTitle}>3. Revisa las fotos</Text>
            <View style={styles.imgRow}>
              {(session.references || []).map(ref => <View key={ref.captureId} style={styles.imgBox}>
                <Text style={styles.muted}>{kindLabel(ref.kind)}</Text>
                {images[ref.captureId] ? <Image accessibilityLabel={kindLabel(ref.kind)} source={{ uri: images[ref.captureId] }} style={styles.img} /> : <Text style={styles.muted}>Foto no disponible</Text>}
              </View>)}
            </View>
            <Primary onPress={commit} loading={busy} loadingLabel="Guardando…">Guardar preparación</Primary>
          </> : null}
          {action === 'done' ? <>
            <Info title="Zona lista" />
            <Primary onPress={() => go('camera-detail')}>Ver cámara</Primary>
          </> : null}
          {action === 'closed' || action === 'unknown' || action === 'capture_missing' ? <>
            <Info title={action === 'capture_missing' ? 'Falta una foto válida' : 'Preparación cerrada'} />
            {status ? <Text style={styles.muted}>{status}</Text> : null}
            {action === 'capture_missing' ? <Primary onPress={() => capture((session.references || []).filter(ref => ref.kind === 'empty').at(-1)?.status === 'ready' ? 'full' : 'empty')} loading={busy}>Repetir foto</Primary> :
              <Primary onPress={() => createSession()} loading={busy}>Preparar de nuevo</Primary>}
          </> : null}
          {!['active', 'cancelled', 'expired', 'failed', 'committing', 'cancel_pending'].includes(session.state) ? <>
            {confirmCancel ? <Text style={styles.muted}>Se descartarán las fotos de esta preparación.</Text> : null}
            <Primary variant="danger" disabled={busy} onPress={onCancelPress}>{confirmCancel ? 'Confirmar cancelación' : 'Cancelar preparación'}</Primary>
            {confirmCancel ? <Primary variant="light" onPress={() => setConfirmCancel(false)}>Seguir preparando</Primary> : null}
          </> : null}
        </View> : null}
        {!locked ? <NavRow label="Cambiar zonas o producto" onPress={() => { d.selectDevice(device); go('shelf-zones'); }} /> : null}
      </>}
  </Shell>;
}
