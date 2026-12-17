import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useDevices, statusLabel } from './DeviceUI';
import { useAuth } from '../../context/AuthContext';
import { deviceAdapter } from '../../services/deviceAdapter';
import { homeTokens as T } from '../../theme/home';
import { shelvesStyles as S } from '../../theme/shelves';
import { devicesListStyles as D } from '../../theme/devicesList';
import { cameraStyles as styles } from '../../theme/camera';
import { CameraLink, CameraPage } from './CameraUI';
import { DevicesAction, DevicesNotice, DevicesSection } from './DevicesUI';
import CloudOffIcon from '../../components/CloudOffIcon';
import RoiOccupancyPanel from './RoiOccupancyPanel';
import { useCameraConnection } from '../../utils/useCameraConnection';
import CameraSnapshot from '../../components/CameraSnapshot';

function photoDate(value) {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime())
    ? date.toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'Fecha no disponible';
}

function cameraMessage(kind = 'photo') {
  if (kind === 'timeout') {
    return 'La foto está tardando más de lo normal. Inténtalo de nuevo en unos segundos.';
  }
  if (kind === 'display') {
    return 'No pudimos mostrar esta foto. Intenta tomar una nueva.';
  }
  return 'No pudimos comunicarnos con la cámara. Verifica que esté encendida e inténtalo de nuevo.';
}

export default function CameraDetailScreen({ go }) {
  const d = useDevices();
  const { accessToken } = useAuth();
  return <CameraDetail key={`${d.branchId}:${d.device?.id}:${accessToken}`} go={go} d={d} accessToken={accessToken} />;
}

function CameraDetail({ go, d, accessToken }) {
  const device = d.device;
  const [snapshot, setSnapshot] = useState(null);
  const [shelf, setShelf] = useState(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [snapshotError, setSnapshotError] = useState('');
  const active = useRef(false);
  const requesting = useRef(false);
  const branchId = d.branchId;
  const deviceId = device?.id;
  const { online } = useCameraConnection({ branchId, deviceId, accessToken });

  useEffect(() => {
    active.current = true;
    let cancelled = false;
    if (!branchId || !deviceId) return () => { active.current = false; };

    deviceAdapter.getDeviceShelf({ branchId, deviceId, accessToken })
      .then(value => { if (!cancelled) setShelf(value); })
      .catch(() => { if (!cancelled) setShelf(null); });

    deviceAdapter.fetchSnapshot({ branchId, deviceId, accessToken })
      .then(value => { if (!cancelled) setSnapshot(value); })
      .catch(error => {
        if (!cancelled && error.status !== 404) setSnapshotError('No pudimos cargar la última foto. Puedes intentar tomar una nueva.');
      })
      .finally(() => { if (!cancelled) setInitialLoading(false); });

    return () => { cancelled = true; active.current = false; };
  }, [branchId, deviceId, accessToken]);

  async function requestSnapshot() {
    if (requesting.current || !deviceId || !branchId) return;
    requesting.current = true;
    setSnapshotLoading(true);
    setSnapshotError('');
    const params = { branchId, deviceId, accessToken };

    try {
      await deviceAdapter.requestSnapshot(params);
      const deadline = Date.now() + 40000;

      while (active.current && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 2500));
        if (!active.current) return;

        let next;
        try {
          next = await deviceAdapter.fetchSnapshot(params);
        } catch (failure) {
          if (failure.status === 404) continue;
          throw failure;
        }

        if (!active.current) return;
        const sameFingerprint = Boolean(next.fingerprint) && next.fingerprint === (snapshot?.fingerprint || '');
        const sameTimestamp = Boolean(next.capturedAt) && next.capturedAt === (snapshot?.capturedAt || '');

        if (!sameFingerprint || !sameTimestamp) {
          setSnapshot(next);
          return;
        }
      }

      if (active.current) setSnapshotError(cameraMessage('timeout'));
    } catch {
      if (active.current) setSnapshotError(cameraMessage());
    } finally {
      requesting.current = false;
      if (active.current) setSnapshotLoading(false);
    }
  }

  if (!deviceId || !branchId) return <CameraPage go={go} title="Cámara">
    <DevicesNotice title="Selecciona una cámara">Vuelve a Equipos y elige la cámara que quieres consultar.</DevicesNotice>
  </CameraPage>;

  return <CameraPage go={go} title={device?.name || 'Cámara'} subtitle={shelf?.name ? `Estante: ${shelf.name}` : device?.location || undefined}>
    <View style={styles.statusRow}>
      <View style={[D.badge, online === false && D.badgeOffline, online == null && D.badgeUnknown]}>
        {online === false ? <CloudOffIcon color={T.warning} size={16} /> : null}
        <Text style={[D.badgeText, online === false && D.badgeOfflineText, online == null && D.badgeUnknownText]}>
          {statusLabel({ online })}
        </Text>
      </View>
    </View>
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text accessibilityRole="header" style={styles.heading}>Vista del estante</Text>
      </View>

      <View style={styles.preview}>
        {snapshot ? <CameraSnapshot
          snapshot={snapshot} branchId={branchId} shelfId={shelf?.id} accessToken={accessToken}
          accessibilityLabel="Última foto del estante"
          onError={() => setSnapshotError(cameraMessage('display'))}
        /> : <View style={styles.empty}>
          {initialLoading ? <ActivityIndicator color={T.primary} /> : null}
          <Text style={styles.emptyTitle}>{initialLoading ? 'Cargando foto…' : 'Aún no hay una foto'}</Text>
          {!initialLoading && <Text style={styles.emptyCopy}>Toma una foto para ver el estante.</Text>}
        </View>}
      </View>

      {snapshot && <Text style={styles.caption}>Última foto · {photoDate(snapshot.capturedAt)}</Text>}
      {snapshotError && snapshot ? <Text style={styles.warning}>Foto sin actualizar</Text> : null}
      {snapshotError ? <DevicesNotice tone="error" title="No pudimos obtener la foto">{snapshotError}</DevicesNotice> : null}

      {snapshotLoading && <View style={styles.progress} accessibilityLiveRegion="polite">
        <ActivityIndicator color={T.primary} />
        <Text style={styles.progressText}>Preparando la foto…</Text>
      </View>}

      <DevicesAction onPress={requestSnapshot} loading={snapshotLoading} loadingLabel="Tomando foto…" disabled={initialLoading}>
        {snapshot ? 'Tomar nueva foto' : 'Tomar foto'}
      </DevicesAction>
    </View>

    {shelf?.id ? <RoiOccupancyPanel key={`${branchId}:${deviceId}:${shelf.id}`} branchId={branchId} shelfId={shelf.id} accessToken={accessToken} cameraOnline={online}
      onPrepare={zone => { d.setZone(zone); go('calibration'); }} /> : null}

    <DevicesSection title="Ajustes de la cámara">
      <CameraLink
        label="Preparar zona"
        onPress={() => { d.selectDevice(device); go('calibration'); }}
      />
      <CameraLink separated
        label={shelf?.id ? 'Configurar zonas' : 'Asociar estante'}
        onPress={() => { d.selectDevice(device); go('shelf-zones'); }}
      />
      <CameraLink separated
        label="Nombre de la cámara"
        onPress={() => { d.selectDevice(device); go('edit-device'); }}
      />
    </DevicesSection>
    <View style={S.dangerZone}>
      <Pressable accessibilityRole="button" accessibilityLabel="Eliminar cámara"
        onPress={() => { d.selectDevice(device); go('delete-device'); }}
        style={({ pressed }) => [styles.delete, pressed && S.pressed]}>
        <Text style={styles.deleteText}>Eliminar cámara</Text>
      </Pressable>
    </View>
  </CameraPage>;
}
