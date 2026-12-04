import { useData, useDevices, statusLabel } from './DeviceUI';
import { DevicesPage, DevicesSection, DeviceRow, DevicesNotice, DevicesAction } from './DevicesUI';

const connection = device => {
  const label = statusLabel(device);
  return {
    label,
    unknown: label === 'Sin información de conexión',
    tone: label === 'Sin conexión' ? 'offline' : null,
  };
};

function BranchDevices({ go }) {
  const d = useDevices();
  const state = useData('listGateways');
  const gateways = Array.isArray(state.data) ? state.data : [];
  const count = gateways.length ? `${gateways.length} ${gateways.length === 1 ? 'equipo' : 'equipos'}` : '';

  return <>
    {state.loading
      ? <DevicesNotice title="Cargando equipos">Estamos consultando los equipos de tu tienda.</DevicesNotice>
      : state.error
        ? <>
          <DevicesNotice title="No pudimos cargar los equipos" tone="error">Revisa tu conexión y vuelve a intentarlo.</DevicesNotice>
          <DevicesAction secondary onPress={state.reload}>Reintentar</DevicesAction>
        </>
        : <>
          <DevicesSection title="Equipo principal" count={count}>
            {gateways.length === 0
              ? <DevicesNotice title="Sin equipo principal">Agrega el equipo principal para conectar los demás.</DevicesNotice>
              : gateways.map((gateway, index) => <DeviceRow key={gateway.id}
                name={gateway.name || 'Equipo principal'} detail="Ver equipos y editar nombre"
                status={connection(gateway)} separated={index > 0}
                onPress={() => { d.setGateway(gateway); go('registered-devices'); }} />)}
          </DevicesSection>
          <DevicesAction secondary onPress={() => { d.setGateway(null); go('registered-devices'); }}>
            Ver todos los equipos
          </DevicesAction>
          <DevicesAction secondary onPress={state.reload}>Actualizar</DevicesAction>
          <DevicesAction onPress={() => go('add-device')}>Agregar equipo</DevicesAction>
        </>}
  </>;
}

export default function DevicesScreen({ go }) {
  const d = useDevices();
  return <DevicesPage go={go} title="Equipos">
    {d.loadingBranches ? <DevicesNotice title="Cargando tiendas">Estamos consultando tus tiendas.</DevicesNotice> : null}
    {d.branchError
      ? <>
        <DevicesNotice title="No pudimos cargar tus tiendas" tone="error">Revisa tu conexión y vuelve a intentarlo.</DevicesNotice>
        <DevicesAction secondary onPress={d.reloadBranches}>Reintentar</DevicesAction>
      </>
      : null}
    {d.branchId
      ? <BranchDevices key={d.branchId} go={go} />
      : <DevicesNotice title="Sin tienda seleccionada">Elige una tienda para ver sus equipos.</DevicesNotice>}
  </DevicesPage>;
}
