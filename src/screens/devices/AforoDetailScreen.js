import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import BatteryState from '../../components/BatteryState';
import CloudOffIcon from '../../components/CloudOffIcon';
import NoReading from '../../components/NoReading';
import { useSafeInsets } from '../../components/safeArea';
import { useAuth } from '../../context/AuthContext';
import { useBattery } from '../../utils/useBattery';
import { homeTokens as T } from '../../theme/home';
import { shelvesStyles as S } from '../../theme/shelves';
import { devicesListStyles as D } from '../../theme/devicesList';
import { deviceDetailStyles as A } from '../../theme/deviceDetail';
import { deviceDate, deviceReading } from '../../utils/deviceDetail';
import { useData, useDevices, deviceLabel, statusLabel } from './DeviceUI';
import { DeviceField, DevicesAction, DevicesNotice, DevicesSection } from './DevicesUI';
import { parseAforoCount } from '../../utils/aforoAdjustment';

function Reading({ label, value, unit, status, error }) {
  const reading = deviceReading(value, unit);
  return <View style={A.reading}>
    <Text style={S.detail}>{label}</Text>
    {reading !== null
      ? <Text style={A.value}>{reading}</Text>
      : <View accessible accessibilityLabel={`${label}: sin lectura`} style={A.missing}>
        <NoReading /><Text style={S.detail}>Sin lectura</Text>
      </View>}
    {error ? <Text accessibilityLiveRegion="polite" style={S.detail}>{error}</Text>
      : status === 'stale' ? <Text style={S.detail}>Lectura sin actualizar</Text> : null}
  </View>;
}

export default function AforoDetailScreen({ go }) {
  const d = useDevices();
  const state = useData('getDevice', { deviceId: d.device?.id }, { poll: true });
  return <AforoDetail key={`${d.branchId}:${d.device?.id}:${state.data?.id || 'loading'}`} d={d} state={state} go={go} />;
}

function AforoDetail({ d, state, go }) {
  const [confirmed, setConfirmed] = useState(null);
  const [name, setName] = useState(state.data?.name || '');
  const [location, setLocation] = useState(state.data?.location || '');
  const [savingMetadata, setBusy] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [adjustmentText, setAdjustmentText] = useState('');
  const [adjustmentError, setAdjustmentError] = useState('');
  const [adjustmentNotice, setAdjustmentNotice] = useState('');
  const adjustingRef = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const busy = savingMetadata || adjusting;
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const saving = useRef(false);
  const device = confirmed
    ? { ...state.data, name: confirmed.name, location: confirmed.location }
    : state.data;
  const { accessToken, user } = useAuth();
  const canAdjust = device?.type === 'occupancy' && (user?.is_superuser
    || ['sudo', 'owner', 'manager', 'rh', 'gerencia'].includes(user?.role?.toLowerCase()));
  const battery = useBattery({ accessToken, branchId: d.branchId, deviceId: device?.id });
  const insets = useSafeInsets();
  const reading = device?.readings;
  const measuredAt = deviceDate(reading?.measuredAt);
  const lastSeenAt = deviceDate(device?.lastSeenAt);
  const dirty = name.trim() !== (device?.name || '').trim() || location.trim() !== (device?.location || '').trim();
  const valid = !!name.trim() && !!location.trim();
  function leave(destination) {
    if (saving.current || adjustingRef.current) return;
    const proceed = () => {
      if (destination === 'delete-device') d.selectDevice(device);
      go(destination);
    };
    if (!dirty) { proceed(); return; }
    Alert.alert('¿Salir sin guardar?', 'Se perderán los cambios del nombre y la ubicación.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Salir sin guardar', style: 'destructive', onPress: proceed },
    ]);
  }
  async function save() {
    if (saving.current || adjustingRef.current || !device?.id || !dirty || !valid) return;
    saving.current = true; setBusy(true); setError(''); setSaved(false);
    try {
      const result = await d.mutate('updateDevice', { deviceId: device.id, name: name.trim(), location: location.trim() });
      if (String(result?.id) !== String(device.id) || !result?.name?.trim() || !result?.location?.trim()) throw new Error('not_confirmed');
      // updateDevice confirms metadata, not a new measurement or heartbeat.
      const next = { ...device, name: result.name, location: result.location };
      setConfirmed(next); setName(next.name); setLocation(next.location);
      d.selectDevice(next); d.setResult(next); setSaved(true);
    } catch {
      setError('No pudimos confirmar los cambios. Intenta de nuevo.');
    } finally { saving.current = false; setBusy(false); }
  }
  function confirmAdjustment() {
    if (!canAdjust || saving.current || adjustingRef.current || !device?.id) return;
    const occupancy = parseAforoCount(adjustmentText);
    setAdjustmentNotice('');
    if (occupancy === null) {
      setAdjustmentError('Escribe una cantidad entera de 0 a 100.');
      return;
    }
    setAdjustmentError('');
    adjustingRef.current = true;
    setAdjusting(true);
    const finish = () => {
      adjustingRef.current = false;
      if (mounted.current) setAdjusting(false);
    };
    Alert.alert('¿Ajustar el aforo?', `Se establecerán ${occupancy} personas en este equipo. `
      + 'Las entradas y salidas acumuladas se conservarán. Evita cruces mientras confirmas.', [
      { text: 'Cancelar', style: 'cancel', onPress: finish },
      { text: 'Confirmar ajuste', onPress: async () => {
        if (!mounted.current) { finish(); return; }
        try {
          const result = await d.mutate('adjustOccupancy', { deviceId: device.id, occupancy });
          if (result?.applied !== true || result.node_id !== device.id || result.occupancy !== occupancy)
            throw new Error('unconfirmed');
          if (mounted.current) {
            setAdjustmentNotice(`El ESP32 confirmó el ajuste a ${occupancy} personas. Esperando la lectura actualizada.`);
            state.refresh?.();
          }
        } catch {
          if (mounted.current) setAdjustmentError(
            'No pudimos confirmar el ajuste. Consulta las lecturas antes de repetir; no se mostrará un éxito sin respuesta del ESP32.');
        } finally { finish(); }
      } },
    ], { cancelable: false });
  }
  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver a Equipos"
          disabled={busy} onPress={() => leave('registered-devices')}
          style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
          <AccountIcon name="back" /><Text style={S.backText}>Equipos</Text>
        </Pressable>
        <Text accessibilityRole="header" style={S.title}>{deviceLabel(device || d.device)}</Text>
      </View>
      {state.loading ? <View style={S.notice} accessibilityLiveRegion="polite">
        <ActivityIndicator color={T.primary} /><Text style={S.detail}>Cargando equipo…</Text>
      </View> : state.error ? <>
        <DevicesNotice tone="error" title="No pudimos cargar el equipo">Intenta de nuevo.</DevicesNotice>
        <DevicesAction onPress={state.reload}>Reintentar</DevicesAction>
      </> : !device?.id ? <DevicesNotice title="No hay un equipo seleccionado">Vuelve a Equipos y elige uno.</DevicesNotice> : <>
        <View style={A.summary}>
          <View style={A.statusRow}>
            <View style={[D.badge, device.online === false && D.badgeOffline, device.online == null && D.badgeUnknown]}>
              {device.online === false ? <CloudOffIcon color={T.warning} size={16} /> : null}
              <Text style={[D.badgeText, device.online === false && D.badgeOfflineText, device.online == null && D.badgeUnknownText]}>
                {statusLabel(device)}
              </Text>
            </View>
          </View>
          <Text style={S.detail}>{lastSeenAt ? `Última comunicación: ${lastSeenAt}` : 'Todavía no hay información de comunicación.'}</Text>
        </View>
        <BatteryState data={battery.data} loading={battery.loading} error={battery.error}
          onPress={battery.refresh} />
        <View style={A.section}>
          <Text accessibilityRole="header" style={D.sectionTitle}>Últimas lecturas recibidas</Text>
          <Text style={S.detail}>Son las últimas guardadas; no indican por sí solas el estado actual.</Text>
          <View style={A.readings}>
            <Reading label="Personas" value={reading?.occupancy} unit="personas"
              status={reading?.statuses?.occupancy} error={reading?.errors?.occupancy} />
            <Reading label="Temperatura" value={reading?.temperature} unit="°C"
              status={reading?.statuses?.temperature} error={reading?.errors?.temperature} />
            <Reading label="Humedad" value={reading?.humidity} unit="%"
              status={reading?.statuses?.humidity} error={reading?.errors?.humidity} />
          </View>
          <Text style={S.detail}>{measuredAt ? `Medición: ${measuredAt}` : 'Sin fecha de medición'}</Text>
          {reading?.errors?.telemetry ? <DevicesNotice tone="error" title={reading.errors.telemetry} /> : null}
          <DevicesAction secondary disabled={busy} onPress={state.refresh}>Actualizar lecturas</DevicesAction>
        </View>
        {canAdjust ? <DevicesSection title="Ajustar aforo">
          <View style={A.facts}>
            <Text style={S.detail}>Indica cuántas personas hay realmente (0 a 100). No borra entradas, salidas ni la configuración del equipo.</Text>
            <DeviceField label="Personas reales" value={adjustmentText} inputMode="numeric"
              autoComplete="off" maxLength={3} editable={!busy}
              onChangeText={value => { setAdjustmentText(value); setAdjustmentError(''); setAdjustmentNotice(''); }} />
            {adjustmentError ? <DevicesNotice tone="error" title={adjustmentError} /> : null}
            {adjustmentNotice ? <DevicesNotice title={adjustmentNotice} /> : null}
            <DevicesAction disabled={busy} loading={adjusting} loadingLabel="Esperando confirmación…"
              onPress={confirmAdjustment}>Ajustar aforo</DevicesAction>
          </View>
        </DevicesSection> : null}
        <DevicesSection title="Datos del equipo">
          <View style={A.facts}>
            <DeviceField label="Nombre" value={name} placeholder="Nombre del equipo" editable={!busy}
              onChangeText={value => { setName(value); setSaved(false); setError(''); }} />
            <DeviceField label="Ubicación" value={location} placeholder="Ubicación o acceso" editable={!busy}
              onChangeText={value => { setLocation(value); setSaved(false); setError(''); }} />
            {error ? <DevicesNotice tone="error" title={error} /> : null}
            {saved ? <DevicesNotice title="Cambios guardados" /> : null}
            <DevicesAction onPress={save} loading={busy} loadingLabel="Guardando…" disabled={!dirty || !valid}>Guardar cambios</DevicesAction>
          </View>
        </DevicesSection>
        <View style={S.dangerZone}>
          <Pressable accessibilityRole="button" accessibilityLabel="Eliminar equipo" disabled={busy} onPress={() => leave('delete-device')}
            style={({ pressed }) => [A.delete, busy && S.disabled, pressed && S.pressed]}>
            <Text style={A.deleteText}>Eliminar equipo</Text>
          </Pressable>
        </View>
      </>}
    </ScrollView>
    <BottomNav go={leave} active="panel" appearance="soft" disabled={busy} />
  </View>;
}
