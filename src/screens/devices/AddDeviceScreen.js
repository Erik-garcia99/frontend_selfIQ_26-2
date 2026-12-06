import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useData, useDevices, deviceLabel } from './DeviceUI';
import { DevicesAction, DevicesNotice, DevicesSection, DeviceField } from './DevicesUI';
import { RegistrationPage, RegistrationSteps, RegistrationProgress, GatewayChoice } from './DeviceRegistrationUI';
import { cameraShelfAvailable, createRegistrationFlow, registrationRoute, registrationTypes } from './deviceRegistrationFlow';
import { registrationStyles as R } from '../../theme/deviceRegistration';
import { shelvesStyles as S } from '../../theme/shelves';
import ArrowUpRight from '../../components/ArrowUpRight';

export default function AddDeviceScreen({ go }) {
  const d = useDevices();
  // La selección y cualquier respuesta anterior pertenecen a una sola tienda.
  return <Registration key={d.branchId} go={go} />;
}

function Registration({ go }) {
  const d = useDevices();
  const gatewaysState = useData('listGateways');
  const shelvesState = useData('listShelves');
  const [flowState, setFlowState] = useState({ phase: 'ready', devices: [], error: '' });
  const [selectedGateway, setSelectedGateway] = useState(d.gateway?.id);
  const [name, setName] = useState('');
  const [shelfId, setShelfId] = useState(null);
  const [validation, setValidation] = useState('');
  const flow = useRef(null);
  const request = useRef(d.request);
  useEffect(() => { request.current = d.request; }, [d.request]);
  const origin = useRef(d.gateway ? 'registered-devices' : 'devices');
  useEffect(() => {
    const controller = createRegistrationFlow({ request: (...args) => request.current(...args), onChange: setFlowState });
    flow.current = controller;
    return () => { flow.current = null; controller.dispose(); };
  }, []);

  const gateways = gatewaysState.data || [];
  const chosen = gateways.length === 1 ? gateways[0] : gateways.find(row => row.id === selectedGateway);
  const { phase, devices, device, result, registered, shelf: linkedShelf, error } = flowState;
  const isCamera = device?.type === 'camera';
  const shelves = shelvesState.data || [];
  const availableShelves = shelves.filter(shelf => cameraShelfAvailable(shelf, device?.id));
  const selectedShelf = shelves.find(shelf => shelf.id === shelfId)
    || (availableShelves.length === 1 ? availableShelves[0] : null);
  const processing = ['starting', 'searching', 'stopping', 'saving'].includes(phase);
  const uncertainSearch = phase === 'search-error';
  const form = phase === 'form' || phase === 'saving' || phase === 'saved';
  const dirty = phase === 'form' && (registered || name !== (device?.name || '') || shelfId);
  function discard(next) {
    if (processing || uncertainSearch) return;
    if (!dirty) return next();
    Alert.alert(registered ? '¿Dejar la asociación para después?' : '¿Salir sin agregar el equipo?',
      registered ? 'La cámara ya está agregada. Puedes terminar de asociar el estante desde su detalle.' : 'Los datos que escribiste no se guardarán.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: next },
    ]);
  }
  function navigate(route) {
    discard(() => go(route));
  }
  function start() {
    if (!chosen) return;
    d.setGateway(chosen);
    void flow.current?.restart(chosen);
  }
  function choose(candidate) {
    setName(candidate.name || ''); setShelfId(null); setValidation('');
    flow.current?.choose(candidate);
  }
  function register() {
    if (!name.trim()) {
      setValidation('Escribe un nombre para identificar el equipo.');
      return;
    }
    if (isCamera && (shelvesState.loading || shelvesState.error || !cameraShelfAvailable(selectedShelf, device.id))) {
      setValidation('Elige un estante disponible con productos asociados.');
      return;
    }
    setValidation('');
    void flow.current?.register({ name, shelf: selectedShelf });
  }
  function openRegistered(route) {
    const confirmed = result || registered;
    if (!confirmed?.id) return;
    d.selectDevice(confirmed); d.setResult(confirmed);
    go(route || registrationRoute(confirmed.type));
  }

  return <RegistrationPage go={navigate} back={() => navigate(origin.current)} busy={processing || uncertainSearch}>
    <RegistrationSteps step={form ? 2 : phase === 'results' ? 1 : 0} />
    {d.branches?.find(branch => branch.id === d.branchId)?.name
      ? <Text style={R.copy}>{d.branches.find(branch => branch.id === d.branchId).name}</Text> : null}
    {error ? <DevicesNotice tone="error" title={error} /> : null}

    {phase === 'ready' ? <>
      <View style={R.introduction}>
        <Text accessibilityRole="header" style={R.heading}>Conecta tu equipo</Text>
        <Text style={R.copy}>Enciéndelo y déjalo cerca del equipo principal de tu tienda.</Text>
      </View>
      {gatewaysState.loading ? <RegistrationProgress title="Cargando equipos">Consultando tu tienda.</RegistrationProgress>
        : gatewaysState.error ? <>
          <DevicesNotice tone="error" title="No pudimos cargar los equipos principales." />
          <DevicesAction secondary onPress={gatewaysState.reload}>Reintentar</DevicesAction>
        </> : !gateways.length ? <DevicesNotice title="Falta el equipo principal">Primero necesitas uno asociado a esta tienda.</DevicesNotice>
          : <View style={R.section}>
            <Text accessibilityRole="header" style={R.optionTitle}>{gateways.length > 1 ? 'Elige el equipo principal' : 'Equipo principal'}</Text>
            <View accessibilityRole={gateways.length > 1 ? 'radiogroup' : undefined} style={R.section}>
              {gateways.map(gateway => <GatewayChoice key={gateway.id} gateway={gateway} only={gateways.length === 1}
                selected={chosen?.id === gateway.id} onPress={() => setSelectedGateway(gateway.id)} />)}
            </View>
            <DevicesAction disabled={!chosen || chosen.online === false} onPress={start}>Buscar equipos</DevicesAction>
          </View>}
    </> : null}

    {phase === 'starting' ? <RegistrationProgress title="Preparando búsqueda">Espera la confirmación del equipo principal.</RegistrationProgress> : null}
    {phase === 'searching' || phase === 'stopping' ? <RegistrationProgress title={phase === 'stopping' ? 'Deteniendo búsqueda' : 'Buscando equipos'}>
      Mantén el equipo encendido y cerca del equipo principal.
    </RegistrationProgress> : null}
    {phase === 'starting' || phase === 'searching' || phase === 'stopping' || uncertainSearch ? <>
      {uncertainSearch ? <DevicesAction onPress={() => flow.current?.retry()}>Consultar de nuevo</DevicesAction> : null}
      <DevicesAction secondary loading={phase === 'stopping'} loadingLabel="Deteniendo…"
        onPress={() => { void flow.current?.stop(); }}>Detener búsqueda</DevicesAction>
    </> : null}

    {phase === 'results' ? <>
      {devices.length ? <DevicesSection title="Elige el equipo que encendiste">
        {devices.map(candidate => <Pressable key={candidate.id} accessibilityRole="button"
          accessibilityLabel={`Elegir ${deviceLabel(candidate)}${candidate.displayCode ? `, ${candidate.displayCode}` : ''}`}
          accessibilityState={{ disabled: !registrationTypes.includes(candidate.type) }}
          disabled={!registrationTypes.includes(candidate.type)} onPress={() => choose(candidate)}
          style={({ pressed }) => [R.option, pressed && S.pressed]}>
          <Text style={R.optionTitle}>{deviceLabel(candidate)}</Text>
          {candidate.displayCode || candidate.macAddress ? <Text style={R.copy}>{candidate.displayCode || candidate.macAddress}</Text> : null}
          {!registrationTypes.includes(candidate.type) ? <Text style={R.copy}>Este tipo de equipo no se puede registrar desde aquí.</Text> : <ArrowUpRight />}
        </Pressable>)}
      </DevicesSection> : <DevicesNotice title="No encontramos equipos">Comprueba que esté encendido y cerca del equipo principal.</DevicesNotice>}
      <DevicesAction secondary onPress={start}>Buscar de nuevo</DevicesAction>
    </> : null}

    {form ? <View style={R.section}>
      <Text accessibilityRole="header" style={R.heading}>{phase === 'saved' ? 'Equipo agregado' : deviceLabel(device)}</Text>
      {phase === 'saved' ? <>
        <DevicesNotice title={result.name || deviceLabel(result)}>{linkedShelf ? `Estante: ${linkedShelf.name}` : null}</DevicesNotice>
        {isCamera ? <DevicesAction onPress={() => openRegistered('shelf-zones')}>Configurar zonas</DevicesAction>
          : device?.type === 'guide' ? <DevicesAction onPress={() => openRegistered()}>Configurar luces</DevicesAction> : null}
        <DevicesAction secondary={isCamera || device?.type === 'guide'} onPress={() => openRegistered()}>Ver equipo</DevicesAction>
        <DevicesAction secondary onPress={() => go('registered-devices')}>Volver a Equipos</DevicesAction>
      </> : <>
        <DeviceField label="Nombre del equipo" value={name} maxLength={120} editable={phase !== 'saving' && !registered}
          onChangeText={value => { setName(value); setValidation(''); }} />
        {isCamera ? <View style={R.section}>
          <Text accessibilityRole="header" style={R.optionTitle}>Estante</Text>
          {shelvesState.loading ? <RegistrationProgress title="Cargando estantes">Consultando tu tienda.</RegistrationProgress>
            : shelvesState.error ? <DevicesNotice tone="error" title="No pudimos cargar los estantes." />
              : !shelves.length ? <DevicesNotice title="Todavía no hay estantes">Crea uno y asocia sus productos antes de agregar la cámara.</DevicesNotice>
                : <View accessibilityRole="radiogroup" accessibilityLabel="Estante de la cámara" style={R.section}>
                  {shelves.map(shelf => {
                    const enabled = cameraShelfAvailable(shelf, device.id);
                    const selected = selectedShelf?.id === shelf.id;
                    return <Pressable key={shelf.id} accessibilityRole="radio" accessibilityLabel={shelf.name}
                      accessibilityState={{ checked: selected, disabled: !enabled || processing }}
                      disabled={!enabled || processing} onPress={() => { setShelfId(shelf.id); setValidation(''); }}
                      style={({ pressed }) => [R.option, selected && R.selected, !enabled && S.disabled, pressed && S.pressed]}>
                      <Text style={R.optionTitle}>{shelf.name}</Text>
                      {!enabled ? <Text style={R.copy}>{shelf.cameraNodeId && shelf.cameraNodeId !== device.id
                        ? 'Ya tiene otra cámara' : 'Primero asocia productos a este estante'}</Text> : null}
                    </Pressable>;
                  })}
                </View>}
          <DevicesAction secondary disabled={processing} onPress={shelvesState.reload}>Actualizar estantes</DevicesAction>
          {!availableShelves.length && !registered ? <DevicesAction secondary disabled={processing}
            onPress={() => navigate('shelves')}>Ver estantes</DevicesAction> : null}
        </View> : null}
        {device?.type === 'guide' ? <Text style={R.copy}>Al agregarla, elige el estante de cada luz en «Configurar luces».</Text> : null}
        {validation ? <DevicesNotice tone="error" title={validation} /> : null}
        <DevicesAction loading={phase === 'saving'} loadingLabel={registered && isCamera ? 'Asociando estante…' : 'Agregando equipo…'}
          onPress={register}>{registered ? 'Asociar estante' : 'Agregar equipo'}</DevicesAction>
        {registered ? <DevicesAction secondary disabled={processing} onPress={() => openRegistered()}>Ver cámara</DevicesAction>
          : <DevicesAction secondary disabled={phase === 'saving'} onPress={() => discard(() => flow.current?.back())}>Elegir otro equipo</DevicesAction>}
      </>}
    </View> : null}
  </RegistrationPage>;
}
