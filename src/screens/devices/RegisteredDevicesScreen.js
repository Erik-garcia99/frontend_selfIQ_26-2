import { useState } from 'react';
import { View } from 'react-native';
import { useData, useDevices, deviceLabel, statusLabel } from './DeviceUI';
import { describeError } from '../../utils/errorMessages';
import {
  DevicesPage, DevicesSection, DeviceRow, DevicesNotice, DevicesAction,
  FilterChips, DevicesPager, DeviceField,
} from './DevicesUI';
import { devicesListStyles as D } from '../../theme/devicesList';

const PAGE_SIZE = 5;
const GROUPS = [
  { id: 'all', label: 'Todos', types: null },
  { id: 'camera', label: 'Cámaras', types: ['camera'] },
  { id: 'occupancy', label: 'Aforo y ambiente', types: ['occupancy', 'environment'] },
  { id: 'guide', label: 'Guía con luz', types: ['guide'] },
];

const connection = device => {
  const label = statusLabel(device);
  return {
    label,
    unknown: label === 'Sin información de conexión',
    tone: label === 'Sin conexión' ? 'offline' : null,
  };
};

const destination = device => device.type === 'guide' ? 'guide'
  : device.type === 'occupancy' ? 'aforo-detail' : 'camera-detail';

function GatewayEditor({ gateway }) {
  const d = useDevices();
  const [name, setName] = useState(gateway.name || '');
  const [savedName, setSavedName] = useState(gateway.name || '');
  const [busy, setBusy] = useState(false);
  const [updatingWifi, setUpdatingWifi] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [wifiMessage, setWifiMessage] = useState('');

  async function updateWifi() {
    if (busy || updatingWifi) return;
    setUpdatingWifi(true); setError(''); setWifiMessage('');
    try {
      await d.mutate('updateDeviceWifi', { gatewayId: gateway.id });
      setWifiMessage('El equipo principal abrió la actualización durante 10 minutos con la red guardada. Mantén la cámara encendida y actualiza el estado de los equipos para comprobar su reconexión.');
    } catch (failure) {
      setError(describeError(failure).message);
    } finally {
      setUpdatingWifi(false);
    }
  }

  async function save() {
    if (busy) return;
    setBusy(true); setError(''); setSaved(false);
    try {
      const result = await d.mutate('updateGateway', { gatewayId: gateway.id, name: name.trim() });
      d.setGateway(result); setName(result.name); setSavedName(result.name); setSaved(true);
    } catch (failure) {
      setError(describeError(failure).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <DevicesNotice title={savedName || 'Equipo principal'}>{statusLabel(gateway)}</DevicesNotice>
    <DeviceField label="Nombre del equipo principal" value={name} editable={!busy}
      onChangeText={value => { setName(value); setSaved(false); }} />
    {error ? <DevicesNotice title="No se pudo guardar" tone="error">{error}</DevicesNotice> : null}
    {saved ? <DevicesNotice title="Nombre guardado">El cambio ya quedó registrado.</DevicesNotice> : null}
    <DevicesAction loading={busy}
      disabled={busy || updatingWifi || !name.trim() || name.trim().length > 120 || name.trim() === savedName}
      onPress={save}>Guardar nombre</DevicesAction>
    <DevicesNotice title="Si los equipos no reconectan">
      Usa la red y contraseña ya guardadas en el equipo principal. No agrega equipos ni borra su configuración.
    </DevicesNotice>
    <DevicesAction secondary loading={updatingWifi} disabled={busy || gateway.online !== true}
      onPress={updateWifi}>Actualizar Wi-Fi de equipos</DevicesAction>
    {wifiMessage ? <DevicesNotice title="Actualización lista">{wifiMessage}</DevicesNotice> : null}
  </>;
}

function GatewayDetails({ gatewayId }) {
  const state = useData('getGateway', { gatewayId });
  return <>
    {state.loading ? <DevicesNotice title="Cargando equipo principal">Estamos consultando sus datos.</DevicesNotice> : null}
    {state.error
      ? <>
        <DevicesNotice title="No pudimos cargar el equipo principal" tone="error">Revisa tu conexión y vuelve a intentarlo.</DevicesNotice>
        <DevicesAction secondary onPress={state.reload}>Reintentar</DevicesAction>
      </>
      : state.data ? <GatewayEditor gateway={state.data} /> : null}
    <DevicesAction secondary onPress={state.reload}>Actualizar equipo principal</DevicesAction>
  </>;
}

export default function RegisteredDevicesScreen({ go }) {
  const d = useDevices();
  const state = useData('listDevices', { gatewayId: d.gateway?.id });
  const devices = Array.isArray(state.data) ? state.data : [];
  const [group, setGroup] = useState('all');
  const [page, setPage] = useState(0);
  const groupKey = `${d.gateway?.id || ''}:${group}`;
  const [lastKey, setLastKey] = useState(groupKey);
  if (groupKey !== lastKey) { setLastKey(groupKey); setPage(0); }

  const current = GROUPS.find(item => item.id === group) || GROUPS[0];
  const filtered = current.types ? devices.filter(device => current.types.includes(device.type)) : devices;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const visible = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const count = filtered.length ? `${filtered.length} ${filtered.length === 1 ? 'equipo' : 'equipos'}` : '';

  return <DevicesPage go={go} title="Equipos">
    {d.gateway ? <GatewayDetails key={d.gateway.id} gatewayId={d.gateway.id} /> : null}

    <FilterChips items={GROUPS} selected={group} onSelect={setGroup} />

    <DevicesSection title={current.label} count={count}>
      {state.loading
        ? <DevicesNotice title="Cargando equipos">Estamos consultando los equipos de tu tienda.</DevicesNotice>
        : state.error
          ? <>
            <DevicesNotice title="No pudimos cargar los equipos" tone="error">Revisa tu conexión y vuelve a intentarlo.</DevicesNotice>
            <View style={D.pad}><DevicesAction secondary onPress={state.reload}>Reintentar</DevicesAction></View>
          </>
          : visible.length === 0
            ? <DevicesNotice title="Sin equipos">
              {current.types ? `No hay equipos de ${current.label.toLowerCase()} en esta vista.` : 'Agrega el primer equipo de tu tienda.'}
            </DevicesNotice>
            : <>
              {visible.map((device, index) => <DeviceRow key={device.id}
                name={device.name || deviceLabel(device)} detail={device.location || undefined}
                status={connection(device)} separated={index > 0}
                onPress={() => { d.selectDevice(device); go(destination(device)); }} />)}
              <View style={D.pad}>
                <DevicesPager page={safePage + 1} totalPages={pages}
                  onPrevious={() => setPage(value => Math.max(0, value - 1))}
                  onNext={() => setPage(value => Math.min(pages - 1, value + 1))} />
              </View>
            </>}
    </DevicesSection>

    <DevicesAction secondary onPress={state.reload}>Actualizar equipos</DevicesAction>
    <DevicesAction onPress={() => go('add-device')}>Agregar equipo</DevicesAction>
  </DevicesPage>;
}
