import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Copy, ErrorNotice, FieldCard, Info, LoadState, Primary, SectionLabel, useData, useDevices,
} from './DeviceUI';
import { describeError } from '../../utils/errorMessages';
import { useAuth } from '../../context/AuthContext';
import { canManage } from '../../utils/validation';
import { deviceAdapter } from '../../services/deviceAdapter';
import { useRoiOccupancy } from '../../utils/useRoiOccupancy.js';
import { roiOccupancyPresentation } from '../../utils/roiOccupancy.js';
import { homeTokens as T } from '../../theme/home';
import { storeReturnRoute } from '../../utils/staffNavigation';
import { ShelfAction, ShelfDetailRow, ShelfDetailSection, ShelfDisclosure, ShelfListCard, ShelfNotice, ShelvesHelp, ShelvesPage } from './ShelvesUI';
import { useSafeInsets } from '../../components/safeArea';
import { shelvesStyles as L } from '../../theme/shelves';
import CameraReadingNotice from '../../components/CameraReadingNotice';
import { useCameraConnection } from '../../utils/useCameraConnection';
import EquipmentMovePanel from './EquipmentMovePanel';
import CameraSnapshot from '../../components/CameraSnapshot';

// Hub de repisa (ME-7 + ME-8, Parte A). Una sola tarjeta expandible reúne
// productos previstos, luces guía y cámara. No hay pantalla de detalle ni
// ruta nueva: se evita fragmentar la configuración en varios saltos.

function lightLabel(light) {
  if (light.name) return light.name;
  return Number.isInteger(light.channel) ? `Luz ${light.channel + 1}` : 'Luz sin nombre';
}

function productStatus(product) {
  return product.active === false ? 'Inactivo' : 'Activo';
}

function lightDetail(light) {
  const current = (light.products || [])[0];
  return current ? current.name : 'Sin producto';
}

// Panel de acciones: mantiene la pantalla limpia y deja las opciones para
// cuando la persona toca la fila que le interesa.
export function Sheet({ visible, title, subtitle, onClose, busy = false, children }) {
  const insets = useSafeInsets();
  const close = () => { if (!busy) onClose(); };
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={insets.top} style={{ flex: 1 }}>
      <Pressable style={L.sheetBackdrop} onPress={close} accessible={false}>
        <Pressable style={L.sheetPanel} onPress={event => event.stopPropagation()} accessible={false} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="none"
            contentContainerStyle={[L.sheetContent, { paddingBottom: 24 + insets.bottom }]}>
            <Text accessibilityRole="header" style={L.sheetTitle}>{title}</Text>
            {subtitle ? <Text style={L.detail}>{subtitle}</Text> : null}
            <View style={L.changes}>{children}</View>
            <ShelfAction secondary disabled={busy} onPress={close}>Cerrar</ShelfAction>
          </ScrollView>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  </Modal>;
}

const CATALOG_PAGE_SIZE = 8;

function CatalogPicker({ shelfId, assignedIds, onAdd, onClose, busy }) {
  const catalog = useData('listProducts');
  const { branchId } = useDevices();
  const { accessToken } = useAuth();
  // null = todavía no sabemos dónde está cada producto; no se ofrece nada.
  const [elsewhere, setElsewhere] = useState(null);
  const [page, setPage] = useState(0);
  useEffect(() => {
    let active = true;
    deviceAdapter.listShelfProductAssignments({ branchId, accessToken }).then(rows => {
      if (!active) return;
      const byProduct = {};
      (rows || []).forEach(row => {
        if (row.shelfId !== shelfId) byProduct[row.productId] = row.shelfName;
      });
      setElsewhere(byProduct);
    }).catch(() => { if (active) setElsewhere({}); });
    return () => { active = false; };
  }, [branchId, accessToken, shelfId]);
  // Solo libres: ni en este estante ni en otro. Lo ya asociado no ocupa espacio.
  const options = elsewhere === null ? [] : (catalog.data || []).filter(product =>
    !assignedIds.has(product.id) && !elsewhere[product.id]);
  const totalPages = Math.max(1, Math.ceil(options.length / CATALOG_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const visible = options.slice(currentPage * CATALOG_PAGE_SIZE, (currentPage + 1) * CATALOG_PAGE_SIZE);
  return <>
    <SectionLabel>Catálogo de productos</SectionLabel>
    <Copy>Un producto solo puede estar en un estante. Aquí solo aparecen los que aún no pertenecen a ninguno.</Copy>
    <LoadState state={catalog}>
      {elsewhere === null ? <Copy>Consultando dónde está cada producto…</Copy> : visible.map(product =>
        <Pressable key={product.id} accessibilityRole="button"
          accessibilityLabel={`Agregar ${product.name}`} disabled={busy}
          onPress={() => onAdd(product.id)} style={({ pressed }) => [S.row, pressed && S.pressed]}>
          <View style={{ flex: 1 }}>
            <Text style={S.rowTitle}>{product.name}</Text>
            <Text style={S.rowDetail}>{`SKU · ${product.sku}`}</Text>
          </View>
          <Text style={S.rowAction}>Agregar</Text>
        </Pressable>)}
      {elsewhere !== null && !options.length
        ? <Info>No quedan productos libres: todos están en algún estante.</Info> : null}
    </LoadState>
    {options.length > CATALOG_PAGE_SIZE ? <View style={S.pager}>
      <ShelfAction secondary disabled={busy || currentPage === 0}
        onPress={() => setPage(currentPage - 1)}>Anterior</ShelfAction>
      <Text style={S.pagerText}>{`${currentPage + 1} / ${totalPages}`}</Text>
      <ShelfAction secondary disabled={busy || currentPage >= totalPages - 1}
        onPress={() => setPage(currentPage + 1)}>Siguiente</ShelfAction>
    </View> : null}
    <Primary variant="light" disabled={busy} onPress={onClose}>Cerrar catálogo</Primary>
  </>;
}

function CameraPicker({ onLink, onClose, busy }) {
  const devices = useData('listDevices');
  const shelves = useData('listShelves');
  const cameras = (devices.data || []).filter(device => device.type === 'camera');
  // Solo se ofrecen cámaras libres: una ya vinculada pertenece a ese estante.
  const available = cameras.filter(camera =>
    !(shelves.data || []).some(shelf => shelf.cameraNodeId === camera.id));
  return <>
    <SectionLabel>Elige la cámara del estante</SectionLabel>
    <Copy>Después de vincularla, marca las zonas y prepara sus referencias vacía y llena.</Copy>
    <LoadState state={devices}><LoadState state={shelves}>
      {available.map(camera => <Pressable key={camera.id} accessibilityRole="button"
        accessibilityLabel={`Vincular ${camera.name || 'cámara'}`} disabled={busy}
        onPress={() => onLink(camera.id)} style={({ pressed }) => [S.row, pressed && S.pressed]}>
        <View style={{ flex: 1 }}>
          <Text style={S.rowTitle}>{camera.name || 'Cámara'}</Text>
          <Text style={S.rowDetail}>Sin estante asociado</Text>
        </View>
        <Text style={S.rowAction}>Vincular</Text>
      </Pressable>)}
      {!available.length ? <Info>
        {cameras.length
          ? 'No hay cámaras disponibles: las registradas ya pertenecen a un estante. Para mover una, abre su estante.'
          : 'No hay cámaras registradas en esta tienda. Puedes agregarlas desde Equipos.'}
      </Info> : null}
    </LoadState></LoadState>
    <Primary variant="light" disabled={busy} onPress={onClose}>Cancelar</Primary>
  </>;
}

// Agregar una luz de una guía LED a este estante. El producto se asocia
// después desde la propia luz, igual que en el resto del hub.
function GuidePicker({ shelfId, onAdd, onClose, busy }) {
  const devices = useData('listDevices');
  const [guide, setGuide] = useState(null);
  const guides = (devices.data || []).filter(device => device.type === 'guide');
  if (guide) return <GuideChannels guide={guide} onAdd={onAdd}
    onBack={() => setGuide(null)} onClose={onClose} busy={busy} />;
  return <>
    <SectionLabel>Guía LED del estante</SectionLabel>
    <Copy>Elige la guía LED para agregar una de sus luces a este estante.</Copy>
    <LoadState state={devices}>
      {guides.map(device => <ShelfDetailRow key={device.id} title={device.name || 'Guía'}
        detail={device.location || 'Guía de luces'} disabled={busy}
        onPress={() => setGuide(device)} />)}
      {!guides.length ? <Info>No hay guías registradas en esta tienda. Puedes agregarlas desde Equipos.</Info> : null}
    </LoadState>
    <Primary variant="light" disabled={busy} onPress={onClose}>Cancelar</Primary>
  </>;
}

function GuideChannels({ guide: device, onAdd, onBack, onClose, busy }) {
  const channels = useData('listLightChannels', { deviceId: device.id });
  const guide = useData('getGuide', { deviceId: device.id });
  const lights = guide.data?.lights || [];
  // Solo LEDs libres: uno ya configurado pertenece a su estante y no se ofrece.
  const free = (channels.data || []).filter(channel =>
    channel.available && !lights.some(light => light.channel === channel.id));
  return <>
    <SectionLabel>{device.name || 'Guía LED'}</SectionLabel>
    <Copy>Elige un LED libre. Se agregará a este estante; después puedes asociarle un producto desde la luz.</Copy>
    <LoadState state={channels}><LoadState state={guide}>
      {free.map(channel => <ShelfDetailRow key={channel.id} title={channel.label || `LED ${channel.id + 1}`}
        detail="Disponible" disabled={busy} onPress={() => onAdd(device, channel)} />)}
      {!free.length ? <Info>Esta guía LED no tiene LEDs libres.</Info> : null}
      {channels.data?.some(channel => channel.declared === false)
        ? <Copy>La guía aún no confirmó sus canales; se muestran los previstos.</Copy> : null}
    </LoadState></LoadState>
    <ShelfAction secondary disabled={busy} onPress={onBack}>Elegir otra guía</ShelfAction>
    <Primary variant="light" disabled={busy} onPress={onClose}>Cancelar</Primary>
  </>;
}

// Resumen ligero de zonas: solo nombre y porcentaje. El panel completo de
// ocupación sigue intacto en su propio archivo para la pantalla de cámara.
function RoiSummaryRow({ branchId, roi, accessToken, cameraOnline }) {
  const telemetry = useRoiOccupancy({ branchId, roiId: roi.id, accessToken });
  const view = roiOccupancyPresentation({ ...telemetry, cameraOnline }, telemetry.now);
  return <View style={L.detailSection}><View style={S.roiRow}>
    <Text style={S.roiName}>{roi.name || 'Zona'}</Text>
    <Text style={S.roiValue}>{view.label}</Text>
  </View>
    {view.camMoved ? <Text style={L.detail}>La cámara se movió. Prepara la zona de nuevo.</Text>
      : <CameraReadingNotice online={cameraOnline} outdated={view.outdated} hasReading={view.label !== '—'} />}
  </View>;
}

function RoiSummary({ branchId, shelfId, accessToken, cameraOnline }) {
  const state = useData('listRois', { branchId, shelfId });
  const rois = state.data?.rois;
  if (!Array.isArray(rois) || rois.length === 0) return null;
  return <View style={S.roiSummary}>
    {rois.map(roi => <RoiSummaryRow key={roi.id} branchId={branchId} roi={roi} accessToken={accessToken} cameraOnline={cameraOnline} />)}
  </View>;
}

// Vista rápida de la cámara dentro de Estantes: foto nueva al entrar y solo
// nombre + porcentaje de cada zona. No edita ROI ni calibra.
function CameraQuickView({ branchId, deviceId, accessToken, go, cameraName }) {
  const d = useDevices();
  const { online } = useCameraConnection({ branchId, deviceId, accessToken });
  const [shelfId, setShelfId] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(false);
  const requesting = useRef(false);
  const snapshotRef = useRef(null);

  useEffect(() => {
    active.current = true;
    deviceAdapter.getDeviceShelf({ branchId, deviceId, accessToken })
      .then(value => { if (active.current) setShelfId(value?.id || null); })
      .catch(() => { if (active.current) setShelfId(null); });
    deviceAdapter.fetchSnapshot({ branchId, deviceId, accessToken })
      .then(value => { if (active.current) { snapshotRef.current = value; setSnapshot(value); } })
      .catch(failure => {
        if (active.current && failure.status !== 404) setError('No pudimos cargar la foto.');
      });
    capture();
    return () => { active.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, deviceId, accessToken]);

  async function capture() {
    if (requesting.current || !branchId || !deviceId) return;
    requesting.current = true;
    setLoading(true); setError('');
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
        const previous = snapshotRef.current;
        const sameFingerprint = Boolean(next.fingerprint) && next.fingerprint === (previous?.fingerprint || '');
        const sameTimestamp = Boolean(next.capturedAt) && next.capturedAt === (previous?.capturedAt || '');
        if (!sameFingerprint || !sameTimestamp) {
          snapshotRef.current = next;
          setSnapshot(next);
          return;
        }
      }
      if (active.current) setError('La foto está tardando. Inténtalo de nuevo.');
    } catch {
      if (active.current) setError('No pudimos tomar la foto. Comprueba la cámara.');
    } finally {
      requesting.current = false;
      if (active.current) setLoading(false);
    }
  }

  return <View style={S.quick}>
    <Text style={S.quickHeading}>{cameraName || 'Cámara'}</Text>
    <View style={S.quickPreview}>
      {snapshot ? <CameraSnapshot
        snapshot={snapshot} branchId={branchId} shelfId={shelfId} accessToken={accessToken}
        accessibilityLabel="Última foto registrada del estante"
        onError={() => setError('No pudimos mostrar esta foto. Intenta tomar una nueva.')}
      /> : <View style={S.quickEmpty}>
        <ActivityIndicator color={T.primary} />
        <Text style={S.quickEmptyText}>Cargando foto…</Text>
      </View>}
    </View>
    {loading ? <Text style={S.quickNote}>Actualizando la foto…</Text> : null}
    {error ? <Text style={S.quickError}>{error}</Text> : null}
    <CameraReadingNotice online={online} outdated={Boolean(error && snapshot)}
      hasReading={Boolean(snapshot)} photo />
    <Primary variant="light" onPress={capture} loading={loading} loadingLabel="Tomando foto…">
      Tomar otra foto
    </Primary>
    {shelfId ? <RoiSummary branchId={branchId} shelfId={shelfId} accessToken={accessToken} cameraOnline={online} /> : null}
    <Primary onPress={() => {
      d.selectDevice({ id: deviceId, name: cameraName || 'Cámara', type: 'camera' });
      go('camera-detail');
    }}>Ver cámara completa</Primary>
  </View>;
}

export function CameraList({ branchId, accessToken, go, shelfId }) {
  const devices = useData('listDevices');
  const shelves = useData('listShelves');
  const cameras = (devices.data || []).filter(device => device.type === 'camera');
  const shelfOf = camera => (shelves.data || []).find(shelf => shelf.cameraNodeId === camera.id);
  // La cámara de otro estante no se repite aquí: se opera desde su estante.
  const mine = cameras.filter(camera => shelfOf(camera)?.id === shelfId);
  const available = cameras.filter(camera => !shelfOf(camera));
  const [selected, setSelected] = useState(null);
  return <>
    <LoadState state={devices}><LoadState state={shelves}>
      {mine.map(camera => <ShelfDetailRow key={camera.id} title={camera.name || 'Cámara'}
        detail="Asociada a este estante" onPress={() => setSelected(camera)} />)}
      {available.map(camera => <ShelfDetailRow key={camera.id} title={camera.name || 'Cámara'}
        detail="Disponible · sin estante asociado" disabled />)}
      {!mine.length && !available.length
        ? <Copy>No hay cámaras asociadas a este estante ni disponibles en la tienda.</Copy> : null}
    </LoadState></LoadState>
    <Sheet visible={!!selected} title={selected?.name || 'Cámara'} onClose={() => setSelected(null)}>
      {selected ? <CameraQuickView key={`${branchId}:${selected.id}:${accessToken}`} branchId={branchId} deviceId={selected.id} accessToken={accessToken}
        go={go} cameraName={selected.name} /> : null}
    </Sheet>
  </>;
}

export function ShelfBody({ shelf, go, manage, onChanged }) {
  const d = useDevices();
  const { accessToken } = useAuth();
  const detail = useData('readShelf', { shelfId: shelf.id });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCatalog, setShowCatalog] = useState(false);
  const [showCameras, setShowCameras] = useState(false);
  const [showGuides, setShowGuides] = useState(false);
  const [sheet, setSheet] = useState(null); // { type, id, view, value }
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [confirmUnlinkLight, setConfirmUnlinkLight] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(shelf.name);
  const [location, setLocation] = useState(shelf.location || '');
  const [showChanges, setShowChanges] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [moving, setMoving] = useState(null);
  const [moveBusy, setMoveBusy] = useState(false);
  const running = useRef(false);

  const data = detail.data || {};
  const products = data.products || [];
  const lights = data.lights || [];
  const assignedIds = new Set(products.map(product => product.id));
  const sheetProduct = sheet?.type === 'product' ? products.find(item => item.id === sheet.id) : null;
  const sheetLight = sheet?.type === 'light' ? lights.find(item => item.id === sheet.id) : null;
  const sheetLightProduct = (sheetLight?.products || [])[0];

  function resetSheet() {
    setSheet(null);
    setConfirmRemove(null);
    setConfirmUnlinkLight(false);
  }

  function closeSheet() {
    if (!running.current) resetSheet();
  }

  async function run(key, action) {
    if (running.current) return;
    running.current = true;
    setBusy(key); setError(''); setNotice('');
    try {
      await action();
    } catch (failure) {
      setError(describeError(failure).message);
    } finally {
      running.current = false;
      setBusy('');
    }
  }

  function refresh(message) {
    setNotice(message);
    detail.reload();
    onChanged();
  }

  function addProduct(productId) {
    run('add', async () => {
      await d.mutate('addShelfProduct', { shelfId: shelf.id, productId });
      setShowCatalog(false);
      refresh('Producto agregado al estante.');
    });
  }

  function linkedLight(productId) {
    return lights.find(light => (light.products || []).some(item => item.id === productId));
  }

  function removeProduct(product) {
    const light = linkedLight(product.id);
    if (light && confirmRemove !== product.id) {
      setConfirmRemove(product.id);
      setError('');
      setNotice('');
      return;
    }
    run(`remove:${product.id}`, async () => {
      // Primero se retira la asociación (el backend bloquea si hay una guía
      // activa) y después el producto de la repisa con confirmación explícita.
      // Así no queda una luz apuntando a un producto que ya no está aquí.
      if (light) await d.mutate('unassignGuideProduct', { productId: product.id });
      await d.mutate('removeShelfProduct', {
        shelfId: shelf.id, productId: product.id, withLight: !!light,
      });
      resetSheet();
      refresh(light ? 'Producto retirado del estante y de su luz.' : 'Producto retirado del estante.');
    });
  }

  function assignToLight(light, productId) {
    run(`assign:${light.id}`, async () => {
      await d.mutate('assignGuideProduct', {
        productId, guidePointId: light.id,
        replaceProductId: sheetLightProduct?.id,
      });
      resetSheet();
      refresh('Producto asociado a la luz.');
    });
  }

  function unassignLightProduct(productId) {
    run(`unassign:${productId}`, async () => {
      await d.mutate('unassignGuideProduct', { productId });
      resetSheet();
      refresh('La luz ya no tiene producto asignado.');
    });
  }

  function unlinkLight(light) {
    run(`unlink:${light.id}`, async () => {
      await d.mutate('unlinkLight', { deviceId: light.nodeId, lightId: light.id });
      resetSheet();
      refresh('Guía LED desvinculada. Su canal quedó disponible.');
    });
  }

  function testLight(light) {
    run(`test:${light.id}`, async () => {
      const result = await d.mutate('testLight', {
        deviceId: light.nodeId, channel: light.channel, durationSeconds: 10,
      });
      resetSheet();
      setNotice(result.status === 'applied'
        ? `Envío aceptado para ${lightLabel(light)}; comprueba la luz (10 s).`
        : result.status === 'rejected'
          ? 'La luz no aceptó la prueba. Comprueba que el canal no esté ocupado.'
          : 'La luz pudo no encender; comprueba el resultado.');
    });
  }

  function saveLight(light) {
    const value = (sheet?.value || '').trim();
    if (!value) return;
    run(`light:${light.id}`, async () => {
      await d.mutate('updateLight', {
        deviceId: light.nodeId, lightId: light.id, name: value,
        shelfId: shelf.id, channel: light.channel,
      });
      resetSheet();
      refresh('Nombre de la luz actualizado.');
    });
  }

  function saveShelf() {
    if (!name.trim()) return;
    run('shelf', async () => {
      await d.mutate('updateShelf', { shelfId: shelf.id, name: name.trim(), location: location.trim() || null });
      setEditing(false);
      refresh('Estante actualizado.');
    });
  }

  function linkCamera(deviceId) {
    run('camera', async () => {
      await d.mutate('linkShelf', { deviceId, shelfId: shelf.id });
      setShowCameras(false);
      refresh('Cámara vinculada al estante.');
    });
  }

  function addGuideLight(guide, channel) {
    run('guide', async () => {
      const light = await d.mutate('addLight', {
        deviceId: guide.id, name: `Luz ${channel.id + 1}`, shelfId: shelf.id, channel: channel.id,
      });
      if (!light?.id) throw new Error('not_confirmed');
      setShowGuides(false);
      refresh(`Guía agregada al estante: ${light.name || `Luz ${channel.id + 1}`}.`);
    });
  }

  function removeShelf() {
    run('delete', async () => {
      await d.mutate('deleteShelf', { shelfId: shelf.id });
      onChanged();
    });
  }

  return <View style={L.detailBody}>
    <ErrorNotice message={error} />
    {notice ? <Info title="Listo">{notice}</Info> : null}

    <LoadState state={detail}>
      <ShelfDetailSection title="Productos del estante">
        {products.map(product => <ShelfDetailRow key={product.id} title={product.name}
          detail={[product.sku, productStatus(product)].filter(Boolean).join(' · ')}
          disabled={!!busy} onPress={() => setSheet({ type: 'product', id: product.id })} />)}
        {!products.length ? <Copy>Este estante todavía no tiene productos asociados.</Copy> : null}
      </ShelfDetailSection>

      <ShelfDetailSection title="Equipos asociados">
        {data.cameraNodeId ? <>
          <Copy>{`Cámara: ${data.cameraName || 'Cámara del estante'}`}</Copy>
          {manage ? <ShelfAction secondary disabled={!!busy} onPress={() => setMoving({
            kind: 'camera', deviceId: data.cameraNodeId, name: data.cameraName || 'Cámara del estante',
          })}>Cambiar estante de la cámara</ShelfAction> : null}
        </> : <Copy>Este estante no tiene cámara asociada.</Copy>}
        {lights.map(light => <ShelfDetailRow key={light.id} title={lightLabel(light)}
          detail={lightDetail(light)} disabled={!!busy}
          onPress={() => setSheet({ type: 'light', id: light.id })} />)}
        {!lights.length ? <Copy>Este estante no tiene luces guía.</Copy> : null}
      </ShelfDetailSection>

      <ShelfDetailSection title="Cámaras">
      <CameraList branchId={d.branchId} accessToken={accessToken} go={go} shelfId={shelf.id} />
      </ShelfDetailSection>

      {manage ? <ShelfDisclosure label="Cambios en este estante" open={showChanges} disabled={!!busy}
        onToggle={() => setShowChanges(value => !value)}>
        <ShelfDetailSection title="Productos, cámara y guía">
          {!showCatalog
            ? <ShelfAction secondary disabled={!!busy} onPress={() => setShowCatalog(true)}>Agregar productos</ShelfAction>
            : <CatalogPicker shelfId={shelf.id} assignedIds={assignedIds} busy={!!busy}
                onAdd={addProduct} onClose={() => setShowCatalog(false)} />}
          {!showCameras
        ? <ShelfAction secondary disabled={!!busy} onPress={() => setShowCameras(true)}>Vincular cámara a este estante</ShelfAction>
        : <CameraPicker busy={!!busy} onLink={linkCamera}
            onClose={() => setShowCameras(false)} />}
          {!showGuides
            ? <ShelfAction secondary disabled={!!busy} onPress={() => setShowGuides(true)}>Agregar guía LED al estante</ShelfAction>
            : <GuidePicker shelfId={shelf.id} busy={!!busy} onAdd={addGuideLight}
                onClose={() => setShowGuides(false)} />}
        </ShelfDetailSection>

        <ShelfDetailSection title="Nombre y ubicación">
        {!editing ? <ShelfAction secondary disabled={!!busy} onPress={() => setEditing(true)}>Editar nombre y ubicación</ShelfAction> : <>
          <FieldCard label="Nombre" value={name} editable={!busy} onChangeText={setName} />
          <FieldCard label="Ubicación (opcional)" value={location} editable={!busy} onChangeText={setLocation} />
          <Primary disabled={!!busy || !name.trim()} loading={busy === 'shelf'} onPress={saveShelf}>Guardar cambios</Primary>
          <Primary variant="light" disabled={!!busy} onPress={() => {
            setEditing(false); setName(shelf.name); setLocation(shelf.location || '');
          }}>Cancelar</Primary>
        </>}
        </ShelfDetailSection>
        <View style={L.dangerZone}>
          {confirmDelete ? <>
            <ShelfNotice title="¿Eliminar este estante?">Si tiene zonas o luces vinculadas, el sistema comprobará si se puede eliminar.</ShelfNotice>
            <Primary variant="danger" disabled={!!busy} loading={busy === 'delete'} onPress={removeShelf}>Confirmar eliminación</Primary>
            <ShelfAction secondary disabled={!!busy} onPress={() => setConfirmDelete(false)}>Conservar estante</ShelfAction>
          </> : <Primary variant="danger" disabled={!!busy} onPress={() => setConfirmDelete(true)}>Eliminar estante</Primary>}
        </View>
      </ShelfDisclosure> : null}
    </LoadState>

    <Sheet visible={!!sheetProduct} title={sheetProduct?.name || ''}
      subtitle={sheetProduct ? `${sheetProduct.sku || ''} · ${productStatus(sheetProduct)}` : ''}
      onClose={closeSheet} busy={!!busy}>
      {sheetProduct ? <>
        {linkedLight(sheetProduct.id)
          ? <Copy>{`Luz asociada: ${lightLabel(linkedLight(sheetProduct.id))}`}</Copy> : null}
        {manage && confirmRemove === sheetProduct.id ? <>
          <Info title="Este producto tiene una luz asociada">
            Se quitará del estante y se retirará su asociación con la luz.
          </Info>
          <Primary variant="danger" disabled={!!busy} loading={busy === `remove:${sheetProduct.id}`}
            onPress={() => removeProduct(sheetProduct)}>Quitar del estante y de la luz</Primary>
          <Primary variant="light" disabled={!!busy} onPress={() => setConfirmRemove(null)}>Cancelar</Primary>
        </> : manage ? <Primary variant="danger" disabled={!!busy}
          onPress={() => removeProduct(sheetProduct)}>Quitar del estante</Primary> : null}
      </> : null}
    </Sheet>

    <Sheet visible={!!sheetLight && sheet?.view !== 'products' && sheet?.view !== 'name'}
      title={sheetLight ? lightLabel(sheetLight) : ''} subtitle={sheetLight ? lightDetail(sheetLight) : ''}
      onClose={closeSheet} busy={!!busy}>
      {sheetLight ? <>
        <Primary disabled={!!busy} loading={busy === `test:${sheetLight.id}`}
          onPress={() => testLight(sheetLight)}>Encender 10 s</Primary>
        {manage ? <Primary variant="light" disabled={!!busy}
          onPress={() => setSheet({ ...sheet, view: 'products' })}>
          {sheetLightProduct ? 'Cambiar producto' : 'Asignar producto'}
        </Primary> : null}
        {manage && sheetLightProduct ? <Primary variant="light" disabled={!!busy}
          onPress={() => unassignLightProduct(sheetLightProduct.id)}>Desvincular LED del producto</Primary> : null}
        {manage ? <Primary variant="light" disabled={!!busy}
          onPress={() => setSheet({ ...sheet, view: 'name', value: sheetLight.name || '' })}>Cambiar nombre</Primary> : null}
        {manage ? (confirmUnlinkLight ? <>
          <Info title="¿Desvincular esta guía LED del estante?">
            El LED dejará de pertenecer al estante y su canal quedará libre para configurarlo de nuevo.
            El producto sigue en el estante.
          </Info>
          <Primary variant="danger" disabled={!!busy} loading={busy === `unlink:${sheetLight.id}`}
            onPress={() => unlinkLight(sheetLight)}>Confirmar desvinculación</Primary>
          <Primary variant="light" disabled={!!busy}
            onPress={() => setConfirmUnlinkLight(false)}>Conservar LED</Primary>
        </> : <Primary variant="danger" disabled={!!busy}
          onPress={() => setConfirmUnlinkLight(true)}>Desvincular guía LED del estante</Primary>) : null}
      </> : null}
    </Sheet>

    <Sheet visible={sheet?.type === 'light' && sheet?.view === 'products'}
      title="Elige un producto" subtitle={sheetLight ? lightLabel(sheetLight) : ''} onClose={closeSheet} busy={!!busy}>
      {products.filter(product => product.id !== sheetLightProduct?.id).map(product =>
        <Pressable key={product.id} accessibilityRole="button"
          accessibilityLabel={`Asociar ${product.name}`} disabled={!!busy}
          onPress={() => assignToLight(sheetLight, product.id)}
          style={({ pressed }) => [S.row, pressed && S.pressed]}>
          <View style={{ flex: 1 }}>
            <Text style={S.rowTitle}>{product.name}</Text>
            <Text style={S.rowDetail}>{product.sku}</Text>
          </View>
          <Text style={S.rowChevron}>›</Text>
        </Pressable>)}
      {!products.length ? <Info>Agrega el producto al estante antes de asignarlo a una luz.</Info> : null}
    </Sheet>

    <Sheet visible={!!moving} title="Cambiar de estante" onClose={() => { if (!moveBusy) setMoving(null); }} busy={moveBusy}>
      {moving ? <EquipmentMovePanel key={`${shelf.id}:${moving.deviceId}:${moving.id || 'camera'}`}
        equipment={moving} source={shelf} onBusy={setMoveBusy}
        onMoved={message => { setMoving(null); setMoveBusy(false); refresh(message); }} /> : null}
    </Sheet>

    <Sheet visible={sheet?.type === 'light' && sheet?.view === 'name'}
      title="Nombre de la luz" onClose={closeSheet} busy={!!busy}>
      {sheetLight ? <>
        <FieldCard label="Nombre" value={sheet.value || ''} editable={!busy}
          onChangeText={value => setSheet({ ...sheet, value })} />
        <Primary disabled={!!busy || !(sheet.value || '').trim()} loading={busy === `light:${sheetLight.id}`}
          onPress={() => saveLight(sheetLight)}>Guardar nombre</Primary>
      </> : null}
    </Sheet>
  </View>;
}

function ShelfCard({ shelf, expanded, onToggle, go, manage, onChanged }) {
  return <ShelfListCard shelf={shelf} expanded={expanded} onToggle={onToggle}>
    {expanded ? <ShelfBody shelf={shelf} go={go} manage={manage} onChanged={onChanged} /> : null}
  </ShelfListCard>;
}

export default function ShelvesScreen({ go, params }) {
  const { branchId } = useDevices();
  const { accessToken } = useAuth();
  // Cambiar de tienda/cuenta reinicia lista, formularios y detalles abiertos.
  if (!branchId) return <ShelvesPage go={go} back={storeReturnRoute(params)}>
    <ShelfNotice title="Elige una tienda">Usa el selector de arriba para ver sus estantes.</ShelfNotice>
  </ShelvesPage>;
  return <ShelvesWorkspace key={JSON.stringify([branchId, accessToken])} go={go} params={params} />;
}

function ShelvesWorkspace({ go, params }) {
  const d = useDevices();
  const { user } = useAuth();
  const manage = canManage(user);
  const state = useData('listShelves');
  const [openId, setOpenId] = useState(params?.shelfId || null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  async function create() {
    if (busy || !name.trim()) return;
    setBusy(true); setError(''); setSaved('');
    try {
      const result = await d.mutate('createBranchShelf', { name: name.trim(), location: location.trim() || null });
      setName(''); setLocation(''); setShowForm(false);
      setSaved('Estante creado. Ya puedes agregar sus productos.');
      if (result?.id) setOpenId(result.id);
      state.reload();
    } catch (failure) {
      setError(describeError(failure).message);
    } finally { setBusy(false); }
  }

  return <ShelvesPage go={go} back={storeReturnRoute(params)} busy={busy}>
    <ErrorNotice message={error} />
    {saved ? <Info title="Listo">{saved}</Info> : null}

    <View style={L.toolbar}>
      {manage && !showForm ? <ShelfAction onPress={() => setShowForm(true)}>Agregar estante</ShelfAction> : null}
      <ShelfAction secondary disabled={state.loading || busy} onPress={state.reload}>{state.loading ? 'Actualizando…' : 'Actualizar'}</ShelfAction>
    </View>
    {manage && showForm ? <View style={L.notice}>
      <Text style={L.noticeTitle}>Nuevo estante</Text>
      <FieldCard label="Nombre" value={name} onChangeText={setName} editable={!busy} />
      <FieldCard label="Ubicación (opcional)" value={location} onChangeText={setLocation} editable={!busy} />
      <Primary onPress={create} loading={busy} disabled={!name.trim()}>Guardar estante</Primary>
      <ShelfAction secondary disabled={busy} onPress={() => setShowForm(false)}>Cancelar</ShelfAction>
    </View> : null}

    {state.loading ? <ShelfNotice title="Cargando estantes">Estamos consultando esta tienda.</ShelfNotice>
      : state.error ? <View style={L.list}>
        <ShelfNotice title="No pudimos cargar los estantes">Revisa tu conexión y vuelve a intentarlo.</ShelfNotice>
        <ShelfAction secondary onPress={state.reload}>Reintentar</ShelfAction>
      </View> : <View style={L.list}>
      {(state.data || []).map(shelf => <ShelfCard key={shelf.id} shelf={shelf} manage={manage} go={go}
        expanded={openId === shelf.id} onChanged={state.reload}
        onToggle={() => setOpenId(openId === shelf.id ? null : shelf.id)} />)}
      {!(state.data || []).length ? <ShelfNotice title="Todavía no hay estantes">
        {manage ? 'Agrega el primero con el botón de arriba.' : 'Cuando se agreguen estantes a esta tienda, aparecerán aquí.'}
      </ShelfNotice> : null}
    </View>}

    {manage ? <ShelvesHelp /> : null}
  </ShelvesPage>;
}

const S = StyleSheet.create({
  card: { backgroundColor: T.surface, borderRadius: 24, padding: 20, gap: 12, borderWidth: 1, borderColor: T.border },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pressed: { opacity: 0.7 },
  cardTitle: { color: T.text, fontSize: 17, fontWeight: '600' },
  cardDetail: { color: T.secondary, fontSize: 14, marginTop: 2 },
  cardHint: { color: T.secondary, fontSize: 13 },
  chevron: { color: T.secondary, fontSize: 22 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { backgroundColor: T.soft, color: T.primary, fontSize: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, overflow: 'hidden' },
  badgeMuted: { backgroundColor: T.background, color: T.secondary },
  body: { gap: 12, paddingTop: 4 },
  rowTitle: { color: T.text, fontSize: 16, fontWeight: '500' },
  rowDetail: { color: T.secondary, fontSize: 14 },
  rowChevron: { color: T.secondary, fontSize: 20 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: T.border },
  rowAction: { color: T.primary, fontSize: 14, fontWeight: '600' },
  sheetBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: T.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 16 },
  sheetTitle: { color: T.text, fontSize: 22, fontWeight: '600' },
  sheetSubtitle: { color: T.secondary, fontSize: 14 },
  sheetActions: { gap: 8 },
  quick: { gap: 12 },
  quickHeading: { color: T.text, fontSize: 18, fontWeight: '600' },
  quickPreview: { backgroundColor: T.soft, borderRadius: 24, overflow: 'hidden', aspectRatio: 4 / 3, justifyContent: 'center' },
  quickEmpty: { padding: 16, alignItems: 'center', gap: 8 },
  quickEmptyText: { color: T.secondary, fontSize: 14 },
  quickNote: { color: T.secondary, fontSize: 14 },
  quickError: { color: T.errorInk, fontSize: 14 },
  roiSummary: { gap: 6 },
  roiRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: T.border },
  roiName: { color: T.text, fontSize: 14, flex: 1 },
  roiValue: { color: T.text, fontSize: 18, fontWeight: '600' },
});
