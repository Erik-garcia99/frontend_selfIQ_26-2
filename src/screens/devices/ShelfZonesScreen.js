import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, PanResponder, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useData, useDevices } from './DeviceUI';
import { CameraPage as Shell, CameraError as ErrorNotice, CameraLoad as LoadState, CameraAction as Primary, CameraNotice as Info, CameraLink as NavRow, CameraHeading as SectionLabel, CameraSheet } from './CameraUI';
import { useAuth } from '../../context/AuthContext';
import { deviceAdapter } from '../../services/deviceAdapter';
import { homeTokens as T } from '../../theme/home';
import { cameraZonesStyles as styles } from '../../theme/cameraZones';
import { cameraStyles } from '../../theme/camera';

const MAX_ZONES = 8;
const MIN_SIDE = 0.03;
const DEFAULT_SIDE = 0.15;
const OVERLAP_LIMIT = 0.02;

function newId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function zonesOverlap(a, b) {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  if (right <= left || bottom <= top) return 0;
  const smaller = Math.min(a.w * a.h, b.w * b.h);
  if (smaller <= 0) return 0;
  return ((right - left) * (bottom - top)) / smaller;
}

function validateZones(zones) {
  if (zones.length > MAX_ZONES) return `Máximo ${MAX_ZONES} zonas por cámara.`;
  const ids = new Set();
  for (const zone of zones) {
    if (!zone.productId) return 'Cada zona necesita un producto asignado.';
    if (zone.w < MIN_SIDE || zone.h < MIN_SIDE) return 'Haz la zona un poco más grande.';
    if (zone.x < 0 || zone.y < 0 || zone.x + zone.w > 1 || zone.y + zone.h > 1) return 'Mantén todas las zonas dentro de la foto.';
    if (ids.has(zone.id)) return 'Hay una zona repetida. Elimínala y vuelve a crearla.';
    ids.add(zone.id);
  }
  for (let i = 0; i < zones.length; i += 1) {
    for (let j = i + 1; j < zones.length; j += 1) {
      if (zonesOverlap(zones[i], zones[j]) > OVERLAP_LIMIT) return 'Separa las zonas para que no queden una encima de otra.';
    }
  }
  return '';
}


// Zona dibujada sobre la foto. Cada zona gestiona su propio arrastre y su
// propio tirador de tamaño. Es importante que el toque no dependa de
// `locationX/locationY` del contenedor: en Android/iOS esas coordenadas son
// relativas al hijo tocado, no al contenedor con el PanResponder, por eso el
// rectángulo aparecía desplazado solo en el teléfono (en web funcionaba).
function ZoneBox({ zone, selected, imageRect, label, onSelect, onMove, onResize, onDelete }) {
  const dragOrigin = useRef(null);
  const resizeOrigin = useRef(null);
  const current = useRef({ zone, onSelect, onMove, onResize, onDelete });
  useEffect(() => {
    current.current = { zone, onSelect, onMove, onResize, onDelete };
  });

  // eslint-disable-next-line react-hooks/refs
  const dragResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    // Sin reclamar en movimiento: así un toque con temblor en el botón ✕ o en
    // el tirador no es robado por la zona.
    onMoveShouldSetPanResponder: () => false,
    onPanResponderGrant: () => {
      const state = current.current;
      state.onSelect();
      dragOrigin.current = { x: state.zone.x, y: state.zone.y };
    },
    onPanResponderMove: (_event, gesture) => {
      const origin = dragOrigin.current;
      if (!origin || imageRect.width === 0 || imageRect.height === 0) return;
      current.current.onMove(
        origin.x + gesture.dx / imageRect.width,
        origin.y + gesture.dy / imageRect.height,
      );
    },
    onPanResponderRelease: () => { dragOrigin.current = null; },
    onPanResponderTerminate: () => { dragOrigin.current = null; },
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
  }), [imageRect.width, imageRect.height]);

  // eslint-disable-next-line react-hooks/refs
  const resizeResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => false,
    onPanResponderGrant: () => {
      const state = current.current;
      state.onSelect();
      resizeOrigin.current = { w: state.zone.w, h: state.zone.h };
    },
    onPanResponderMove: (_event, gesture) => {
      const origin = resizeOrigin.current;
      if (!origin || imageRect.width === 0 || imageRect.height === 0) return;
      current.current.onResize(
        origin.w + gesture.dx / imageRect.width,
        origin.h + gesture.dy / imageRect.height,
      );
    },
    onPanResponderRelease: () => { resizeOrigin.current = null; },
    onPanResponderTerminate: () => { resizeOrigin.current = null; },
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
  }), [imageRect.width, imageRect.height]);

  return (
    <View
      style={[styles.zone, {
        left: imageRect.x + zone.x * imageRect.width,
        top: imageRect.y + zone.y * imageRect.height,
        width: Math.max(24, zone.w * imageRect.width),
        height: Math.max(24, zone.h * imageRect.height),
        borderColor: selected ? T.primary : T.secondary,
      }, selected ? cameraStyles.zoneActive : cameraStyles.zoneIdle]}
      {...dragResponder.panHandlers}
    >
      <Text style={styles.zoneLabel} numberOfLines={1}>{label}</Text>
      {selected ? (
        <>
          <View style={styles.resizeHandle} {...resizeResponder.panHandlers}><View style={styles.resizeDot} /></View>
          <TouchableOpacity
            accessibilityRole="button" accessibilityLabel={`Borrar ${label}`}
            style={styles.delete}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            onPress={() => onDelete(zone.id)}
          >
            <Text style={styles.deleteText}>✕</Text>
          </TouchableOpacity>
        </>
      ) : null}
    </View>
  );
}

function friendlyCameraError(failure, fallback) {
  const status = Number(failure?.status ?? 0);
  if (status === 409) return 'La información cambió mientras editabas. Vuelve a cargar la pantalla e inténtalo de nuevo.';
  if (status === 401 || status === 403) return 'No tienes permiso para hacer este cambio. Vuelve a iniciar sesión o consulta con un administrador.';
  if (status === 404) return 'No encontramos la cámara o el estante. Vuelve a la lista de dispositivos y abre esta pantalla de nuevo.';
  if (status === 408 || status === 502 || status === 503 || status === 504) return 'No pudimos comunicarnos con la cámara. Verifica que esté encendida e inténtalo de nuevo.';
  if (status === 0) return 'No pudimos comunicarnos con el sistema. Revisa tu conexión e inténtalo de nuevo.';
  return fallback;
}

export default function ShelfZonesScreen({ go: navigate }) {
  const d = useDevices();
  const shelvesState = useData('listShelves');
  const { accessToken } = useAuth();
  const device = d.device;
  const branchId = d.branchId;
  const deviceId = device?.id;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [shelf, setShelf] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [products, setProducts] = useState([]);
  const [zones, setZones] = useState([]);
  const [baseVersion, setBaseVersion] = useState(0);
  const [selected, setSelected] = useState(null);
  const [productPicker, setProductPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(false);
  const [saved, setSaved] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingShelf, setEditingShelf] = useState(false);
  const [shelfNameDraft, setShelfNameDraft] = useState('');
  const [shelfLocationDraft, setShelfLocationDraft] = useState('');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [imageSize, setImageSize] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [shelfBusy, setShelfBusy] = useState(false);
  const [pendingRoute, setPendingRoute] = useState(null);
  const photoRequest = useRef(false);
  const zoneSaveBusy = useRef(false);
  const shelfRequest = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  function go(route) {
    if (saving || applying || shelfBusy) return;
    if (dirty) { setPendingRoute(route); return; }
    navigate(route);
  }

  const draftRef = useRef(null);   // { startX, startY, id } mientras se dibuja



  const load = useCallback(async () => {
    if (!branchId || !deviceId) return;
    setLoading(true);
    setError('');
    try {
      const shelfValue = await deviceAdapter.getDeviceShelf({ branchId, deviceId, accessToken });
      if (!shelfValue) {
        setShelf(null);
        setLoading(false);
        return;
      }
      setShelf(shelfValue);
      setShelfNameDraft(shelfValue?.name || '');
      setShelfLocationDraft(shelfValue?.location || '');
      const [roiData, productList, photo] = await Promise.all([
        deviceAdapter.listRois({ branchId, shelfId: shelfValue.id, accessToken }),
        deviceAdapter.listProducts({ branchId, accessToken }),
        deviceAdapter.fetchSnapshot({ branchId, deviceId, accessToken }).catch(() => null),
      ]);
      setProducts(productList || []);
      setZones((roiData?.rois || []).map((roi) => ({
        id: roi.id,
        fromDb: true,
        productId: roi.productId ?? roi.product_id ?? null,
        name: roi.name || '',
        x: Number(roi.x ?? roi.bboxX ?? 0),
        y: Number(roi.y ?? roi.bboxY ?? 0),
        w: Number(roi.w ?? roi.bboxW ?? 0.2),
        h: Number(roi.h ?? roi.bboxH ?? 0.2),
      })));
      setBaseVersion(roiData?.version ?? 0);
      setDirty(false);
      setSnapshot(photo);
      if (photo?.uri) {
        Image.getSize(photo.uri, (w, h) => {
          if (w > 0 && h > 0) setImageSize({ width: w, height: h });
        }, () => setImageSize(null));
      } else {
        setImageSize(null);
      }
    } catch (failure) {
      setError(friendlyCameraError(failure, 'No pudimos cargar la configuración. Inténtalo de nuevo.'));
    } finally {
      setLoading(false);
    }
  }, [branchId, deviceId, accessToken]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function linkShelf(shelfId) {
    if (shelfRequest.current) return;
    shelfRequest.current = true; setShelfBusy(true); setError('');
    try {
      const updated = await deviceAdapter.linkShelf({ branchId, deviceId, shelfId, accessToken });
      if (updated?.id) { setShelf(updated); await load(); }
    } catch (failure) {
      setError(friendlyCameraError(failure, 'No pudimos vincular el estante. Revisa que tenga productos asociados.'));
    } finally { shelfRequest.current = false; setShelfBusy(false); }
  }

  function updateZone(id, patch) {
    setDirty(true); setSaved('');
    setZones((previous) => previous.map((zone) => (zone.id === id ? { ...zone, ...patch } : zone)));
  }

  // Desplazar una zona usando deltas del gesto (no coordenadas absolutas).
  function moveZone(id, x, y) {
    setDirty(true); setSaved('');
    setZones((previous) => previous.map((zone) => (
      zone.id === id
        ? { ...zone, x: clamp(x, 0, 1 - zone.w), y: clamp(y, 0, 1 - zone.h) }
        : zone
    )));
  }

  // Redimensionar una zona usando deltas del gesto.
  function resizeZone(id, w, h) {
    setDirty(true); setSaved('');
    setZones((previous) => previous.map((zone) => (
      zone.id === id
        ? { ...zone, w: clamp(w, MIN_SIDE, 1 - zone.x), h: clamp(h, MIN_SIDE, 1 - zone.y) }
        : zone
    )));
  }

  const imageRect = useMemo(() => {
    const iw = imageSize?.width || size.width || 1;
    const ih = imageSize?.height || size.height || 1;
    const scale = Math.min(size.width / iw, size.height / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    return { x: (size.width - dw) / 2, y: (size.height - dh) / 2, width: dw, height: dh };
  }, [size, imageSize]);

  // Capa de fondo: solo crea zonas nuevas. Las zonas existentes viven en una
  // capa superior y gestionan su propio toque, así que aquí el evento siempre
  // apunta a esta capa y `locationX/locationY` es la posición correcta.
  const startPan = useCallback((event) => {
    if (imageRect.width === 0 || imageRect.height === 0 || saving || applying) return false;
    const { locationX, locationY } = event.nativeEvent;
    const x = clamp((locationX - imageRect.x) / imageRect.width, 0, 1);
    const y = clamp((locationY - imageRect.y) / imageRect.height, 0, 1);
    const zone = { id: newId(), x, y, w: 0, h: 0, productId: null, name: '' };
    setDirty(true); setSaved('');
    draftRef.current = { startX: x, startY: y, id: zone.id };
    setZones((previous) => [...previous, zone]);
    setSelected(zone.id);
  }, [imageRect, saving, applying]);

  const movePan = useCallback((event) => {
    const draft = draftRef.current;
    if (!draft || imageRect.width === 0 || imageRect.height === 0) return;
    const { locationX, locationY } = event.nativeEvent;
    const x = clamp((locationX - imageRect.x) / imageRect.width, 0, 1);
    const y = clamp((locationY - imageRect.y) / imageRect.height, 0, 1);
    setZones((previous) => previous.map((zone) => {
      if (zone.id !== draft.id) return zone;
      return {
        ...zone,
        x: Math.min(draft.startX, x),
        y: Math.min(draft.startY, y),
        w: Math.max(MIN_SIDE, Math.abs(x - draft.startX)),
        h: Math.max(MIN_SIDE, Math.abs(y - draft.startY)),
      };
    }));
  }, [imageRect]);

  const endPan = useCallback(() => {
    const draft = draftRef.current;
    draftRef.current = null;
    if (!draft) return;
    // Un toque sin arrastre crea una zona de tamaño inicial utilizable.
    setZones((previous) => previous.map((zone) => {
      if (zone.id !== draft.id || (zone.w >= DEFAULT_SIDE && zone.h >= DEFAULT_SIDE)) return zone;
      const w = Math.max(MIN_SIDE, DEFAULT_SIDE);
      const h = Math.max(MIN_SIDE, DEFAULT_SIDE);
      return { ...zone, x: clamp(zone.x, 0, 1 - w), y: clamp(zone.y, 0, 1 - h), w, h };
    }));
  }, []);

  // eslint-disable-next-line react-hooks/refs
  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => startPan(e),
    onPanResponderMove: (e) => movePan(e),
    onPanResponderRelease: () => endPan(),
    onPanResponderTerminate: () => endPan(),
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
  }), [startPan, movePan, endPan]);

  function deleteZone(id) {
    setDirty(true); setSaved('');
    setZones((previous) => previous.filter((zone) => zone.id !== id));
    if (selected === id) setSelected(null);
  }

  const validationError = validateZones(zones);

  async function doSaveAndApply() {
    if (zoneSaveBusy.current) return;
    zoneSaveBusy.current = true;
    setSaving(true);
    setDirty(true);
    setError('');
    setSaved('');
    try {
      const payload = zones.map((zone, index) => ({
        id: zone.fromDb ? zone.id : null,
        product_id: zone.productId,
        name: zone.name || `Zona ${index + 1}`,
        x: zone.x,
        y: zone.y,
        w: zone.w,
        h: zone.h,
        visual_capacity_units: null,
      }));
      const result = await d.mutate('saveRois', {
        branchId, shelfId: shelf.id, baseVersion, rois: payload,
      });
      const version = result?.version ?? baseVersion + 1;
      if (Array.isArray(result?.rois) && result.rois.length === zones.length) {
        setZones(result.rois.map((roi) => ({
          id: roi.id,
          fromDb: true,
          productId: roi.product_id ?? roi.productId ?? null,
          name: roi.name || '',
          x: Number(roi.x),
          y: Number(roi.y),
          w: Number(roi.w),
          h: Number(roi.h),
        })));
      }
      setBaseVersion(version);
      setApplying(true);
      setSaving(false);
      const applied = await d.mutate('applyRois', { branchId, shelfId: shelf.id, version });
      if (!applied?.confirmed && applied?.ok !== true) throw new Error('camera_not_confirmed');
      setSaved('Cambios guardados.');
      setDirty(false);
    } catch (failure) {
      setError(friendlyCameraError(failure, 'No pudimos guardar los cambios. Verifica que la cámara esté encendida e inténtalo de nuevo.'));
    } finally {
      zoneSaveBusy.current = false;
      setSaving(false);
      setApplying(false);
    }
  }

  async function saveAndApply() {
    if (!shelf || validationError || saving || applying || zoneSaveBusy.current) return;
    if (zones.length === 0) {
      setConfirmDelete(true);
      return;
    }
    await doSaveAndApply();
  }

  function confirmDeleteZones() {
    setConfirmDelete(false);
    doSaveAndApply();
  }

  async function saveShelfDetails() {
    if (!shelf?.id || !shelfNameDraft.trim() || shelfRequest.current) return;
    shelfRequest.current = true; setShelfBusy(true); setError('');
    try {
      const updated = await deviceAdapter.updateShelf({
        branchId, shelfId: shelf.id, name: shelfNameDraft.trim(),
        location: shelfLocationDraft.trim() || null, accessToken,
      });
      if (!updated?.id) throw new Error('not_confirmed');
      setShelf(updated);
      setEditingShelf(false);
    } catch (failure) {
      setError(friendlyCameraError(failure, 'No pudimos guardar los datos de la repisa.'));
    } finally { shelfRequest.current = false; setShelfBusy(false); }
  }

  async function takePhoto() {
    if (photoRequest.current) return;
    photoRequest.current = true; setPhotoBusy(true); setError('');
    const params = { branchId, deviceId, accessToken };
    try {
      await deviceAdapter.requestSnapshot(params);
      const deadline = Date.now() + 40000;
      while (mounted.current && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 2500));
        if (!mounted.current) return;
        let next;
        try { next = await deviceAdapter.fetchSnapshot(params); }
        catch (failure) { if (failure.status === 404) continue; throw failure; }
        if (!mounted.current) return;
        if (!snapshot || next.fingerprint !== snapshot.fingerprint || next.capturedAt !== snapshot.capturedAt) {
          setSnapshot(next); setImageSize(null); return;
        }
      }
      if (mounted.current) setError('La foto está tardando. Intenta de nuevo.');
    } catch (failure) {
      if (mounted.current) setError(friendlyCameraError(failure, 'No pudimos tomar la foto.'));
    } finally {
      photoRequest.current = false;
      if (mounted.current) setPhotoBusy(false);
    }
  }

  if (!deviceId || !branchId) return <Shell go={go} title="Configurar zonas" back="camera-detail">
    <Info title="Selecciona una cámara" />
  </Shell>;

  if (loading) return <Shell go={go} title="Configurar zonas" back="camera-detail" busy={shelfBusy}>
    <View style={styles.center}><ActivityIndicator color={T.primary} /><Text style={styles.muted}>Cargando zonas…</Text></View>
  </Shell>;

  if (!shelf) return <Shell go={go} title="Configurar zonas" back="camera-detail" busy={shelfBusy}>
    <Info title="Elige un estante" />
    <Primary variant="light" onPress={() => go('shelves')}>Ir a Estantes</Primary>
    <SectionLabel>Estantes</SectionLabel>
    <LoadState state={shelvesState}>
      {(shelvesState.data || []).map(item => <NavRow key={item.id} label={item.name}
        detail={item.location || 'Sin ubicación'} onPress={() => linkShelf(item.id)} />)}
      {!(shelvesState.data || []).length ? <Info title="Aún no hay estantes" /> : null}
    </LoadState>
    <ErrorNotice message={error} />
  </Shell>;

  if (!snapshot) return <Shell go={go} title="Configurar zonas" back="camera-detail">
    <Info title="Toma una foto para marcar las zonas" />
    <Primary onPress={takePhoto} loading={photoBusy} loadingLabel="Esperando foto…">Tomar foto</Primary>
    <ErrorNotice message={error} />
  </Shell>;

  const selectedZone = zones.find((zone) => zone.id === selected) || null;

  return <Shell go={go} title="Configurar zonas" subtitle={shelf?.name} back="camera-detail" busy={saving || applying || shelfBusy}>
    {shelf ? <TouchableOpacity disabled={saving || applying} style={styles.editShelfButton} onPress={() => { setShelfNameDraft(shelf.name || ''); setShelfLocationDraft(shelf.location || ''); setEditingShelf(true); }}>
      <Text style={styles.editShelfText}>Editar estante</Text>
    </TouchableOpacity> : null}
    <ErrorNotice message={error} />
    {saved ? <Info title="Listo">{saved}</Info> : null}
    {saved ? <NavRow
      label="Preparar zonas"
      onPress={() => { d.selectDevice(device); go('calibration'); }}
    /> : null}
    <View style={styles.preview} onLayout={(event) => {
      const { width, height } = event.nativeEvent.layout;
      if (width !== size.width || height !== size.height) setSize({ width, height });
    }}>
      <Image
        accessibilityLabel="Foto para marcar zonas"
        source={{ uri: snapshot.uri }}
        style={StyleSheet.absoluteFill}
        resizeMode="contain"
        onLoad={(event) => {
          // El propio Image reporta el tamaño real decodificado: es más fiable
          // en móvil que Image.getSize con data URI.
          const source = event?.nativeEvent?.source;
          if (source?.width > 0 && source?.height > 0) {
            setImageSize((previous) => (
              previous?.width === source.width && previous?.height === source.height
                ? previous
                : { width: source.width, height: source.height }
            ));
          }
        }}
      />
      {/* Fondo: crear zonas nuevas. Es una capa sin hijos, así que el toque
          siempre se mide contra ella y no contra una zona concreta. */}
      <View style={StyleSheet.absoluteFill} pointerEvents={saving || applying ? 'none' : 'auto'} {...panResponder.panHandlers} />
      {/* Zonas encima, cada una con su propio toque, arrastre y tirador. */}
      <View style={StyleSheet.absoluteFill} pointerEvents={saving || applying ? 'none' : 'box-none'}>
        {zones.map((zone) => (
          <ZoneBox
            key={zone.id}
            zone={zone}
            selected={selected === zone.id}
            imageRect={imageRect}
            label={zone.productId
              ? (products.find((p) => p.id === zone.productId)?.name || 'Producto')
              : 'Sin producto'}
            onSelect={() => setSelected(zone.id)}
            onMove={(x, y) => moveZone(zone.id, x, y)}
            onResize={(w, h) => resizeZone(zone.id, w, h)}
            onDelete={deleteZone}
          />
        ))}
      </View>
    </View>
    <Text style={styles.hint}>
      Arrastra para marcar una zona y elige su producto. Máximo {MAX_ZONES}.
    </Text>

    {selectedZone && (
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Zona seleccionada</Text>
        <View style={styles.row}>
          <Text style={styles.label}>Producto</Text>
          <TouchableOpacity disabled={saving || applying} accessibilityRole="button" accessibilityLabel="Elegir producto" style={styles.pickerButton} onPress={() => setProductPicker(true)}>
            <Text style={styles.pickerText}>
              {selectedZone.productId ? (products.find((p) => p.id === selectedZone.productId)?.name || 'Producto') : 'Elegir producto'}
            </Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity disabled={saving || applying} style={styles.danger} onPress={() => deleteZone(selectedZone.id)}>
          <Text style={styles.dangerText}>Borrar zona</Text>
        </TouchableOpacity>
        {selectedZone.fromDb && !dirty ? <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Preparar esta zona"
          disabled={saving || applying}
          style={styles.calibrate}
          onPress={() => {
            d.setZone({ id: selectedZone.id, name: selectedZone.name, productId: selectedZone.productId });
            go('calibration');
          }}
        >
          <Text style={styles.calibrateText}>Preparar esta zona</Text>
        </TouchableOpacity> : null}
      </View>
    )}

    <Primary onPress={saveAndApply} loading={saving || applying} loadingLabel="Guardando…" disabled={!!validationError}>
      {zones.length === 0 ? 'Borrar todas las zonas' : 'Guardar cambios'}
    </Primary>
    {validationError ? <ErrorNotice message={validationError} /> : null}

    {productPicker && (
      <CameraSheet title="Elegir producto" onClose={() => setProductPicker(false)}>
          <ScrollView style={styles.productList} keyboardShouldPersistTaps="handled">
            {products.length === 0 && (
              <View style={styles.emptyProducts}>
                <Text style={styles.muted}>Aún no hay productos.</Text>
                <TouchableOpacity style={styles.pickerButton} onPress={() => { setProductPicker(false); go('products'); }}>
                  <Text style={styles.pickerText}>Ir a Productos</Text>
                </TouchableOpacity>
              </View>
            )}
            {products.map((product) => (
              <TouchableOpacity
                key={product.id}
                accessibilityRole="button" accessibilityLabel={product.name}
                style={styles.productRow}
                onPress={() => {
                  if (selected) updateZone(selected, { productId: product.id, name: product.name });
                  setProductPicker(false);
                }}
              >
                <Text style={styles.productName}>{product.name}</Text>
                <Text style={styles.productSku}>SKU · {product.sku}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
      </CameraSheet>
    )}
    {confirmDelete && (
      <CameraSheet title="¿Borrar todas las zonas?" onClose={() => setConfirmDelete(false)}>
        <Text style={styles.muted}>Se quitarán de esta cámara. Esta acción no se puede deshacer.</Text>
        <Primary variant="danger" onPress={confirmDeleteZones}>Borrar zonas</Primary>
      </CameraSheet>
    )}
    {editingShelf && (
      <CameraSheet title="Editar estante" onClose={() => setEditingShelf(false)} busy={shelfBusy}>
        <Text style={styles.label}>Nombre</Text>
        <TextInput accessibilityLabel="Nombre del estante" style={styles.input} value={shelfNameDraft} editable={!shelfBusy} onChangeText={setShelfNameDraft} placeholder="Nombre" />
        <Text style={styles.label}>Ubicación</Text>
        <TextInput accessibilityLabel="Ubicación del estante" style={styles.input} value={shelfLocationDraft} editable={!shelfBusy} onChangeText={setShelfLocationDraft} placeholder="Opcional" />
        <ErrorNotice message={error} />
        <Primary onPress={saveShelfDetails} loading={shelfBusy} disabled={!shelfNameDraft.trim()}>Guardar</Primary>
      </CameraSheet>
    )}
    {pendingRoute ? <CameraSheet title="¿Salir sin guardar?" onClose={() => setPendingRoute(null)}>
      <Text style={styles.muted}>Se perderán los cambios que hiciste en las zonas.</Text>
      <Primary variant="danger" onPress={() => navigate(pendingRoute)}>Salir sin guardar</Primary>
    </CameraSheet> : null}
  </Shell>;
}
