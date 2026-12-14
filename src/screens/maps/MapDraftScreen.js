import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Text, View } from 'react-native';
import { Info, FieldCard, Primary } from '../../components/layout';
import { MapPage as Screen, MapHeader as Head, MapDisclosure } from '../../components/maps/MapUI';
import { mapStyles as S } from '../../theme/maps';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { mapService } from '../../services/mapService';
import { areaFields, mapDraftError, resizeDraft } from '../../utils/mapDraft';
import { canEditMap } from '../../utils/validation';
import { colors as C } from '../../theme/colors';
import MapViewport from '../../components/maps/MapViewport';
import MapAssociations from '../../components/maps/MapAssociations';
import { associateMapShelf, linksForElements } from '../../utils/mapLinks';
import { changeEditor, duplicateMapElement, editorDocument, editorHistory, elementForMap,
  MAX_MAP_ELEMENTS, moveMapElement, resizeMapCorner, rotateMapElement, travelEditor } from '../../utils/mapEditor';

function sameMapDocument(a, b) {
  return a?.width === b?.width && a?.height === b?.height
    && Array.isArray(a?.elements) && a.elements.length === b?.elements?.length
    && a.elements.every((element, index) => ['id', 'kind', 'x', 'y', 'width', 'height', 'rotation'].every(
      key => element[key] === b.elements[index][key]) && (element.label || '') === (b.elements[index].label || ''));
}

export default function MapDraftScreen({ go }) {
  const { user, accessToken } = useAuth();
  const { branchId, branches } = useDevices();
  const branch = branches.find(item => item.id === branchId);
  if (!canEditMap(user)) return <Screen go={go} active="panel"><Head title="Mapa del local" /><Info>No tienes permiso para editar el mapa.</Info></Screen>;
  if (!branchId) return <Screen go={go} active="panel"><Head title="Mapa del local" back="Tienda" onBack={() => go('panel')} /><Info>Selecciona una sucursal en Tienda para preparar su mapa.</Info></Screen>;
  return <DraftWorkspace key={`${user.id}:${branchId}`} branchId={branchId} branchName={branch?.name}
    accessToken={accessToken} go={go} />;
}

export function DraftWorkspace({ branchId, branchName, accessToken, go }) {
  const [saved, setSaved] = useState(null);
  const [history, setHistory] = useState(() => editorHistory({ fields: null, elements: [], links: [] }));
  const { fields, elements, links } = history.present;
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [mapGestureActive, setMapGestureActive] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [mode, setMode] = useState('move');
  const [canvasRevision, setCanvasRevision] = useState(0);
  const [needsPublish, setNeedsPublish] = useState(false);
  const [pickerTarget, setPickerTarget] = useState(null);
  const saving = useRef(false);
  const mounted = useRef(true);
  const gestureGroup = useRef(null);
  const nextGesture = useRef(0);
  const preview = useMemo(() => {
    if (!fields) return { document: null, error: '' };
    try { return { document: editorDocument(saved?.document, fields, elements), error: '' }; }
    catch (failure) { return { document: null, error: failure.message }; }
  }, [saved, fields, elements]);
  const currentLinks = useMemo(() => linksForElements(links, elements), [links, elements]);
  const dirty = fields !== null && (!preview.document || JSON.stringify(preview.document)
    !== JSON.stringify(saved?.document || resizeDraft(null, areaFields(null)))
    || JSON.stringify(currentLinks) !== JSON.stringify(linksForElements(saved?.links, saved?.document?.elements)));
  const selected = elements.find(element => element.id === selectedId);
  const canDraw = mode !== 'review' && mode !== 'associate';

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    // Renovar el token no debe recargar encima de cambios sin guardar.
    if (saved !== null) return;
    let active = true;
    mapService.readDraft({ branchId, accessToken }).then(result => {
      if (!active) return;
      setSaved(result);
      setHistory(editorHistory({ fields: areaFields(result.document), elements: result.document?.elements || [],
        links: result.links || [] }));
      setError(''); setConflict(false); setSelectedId(null); setNeedsPublish(Boolean(result.document));
    }).catch(failure => { if (active) setError(mapDraftError(failure)); });
    return () => { active = false; };
  }, [branchId, accessToken, attempt, saved]);

  const leave = (next, params) => {
    if (saving.current) return;
    if (!dirty) return go(next, params);
    Alert.alert('Cambios sin guardar', 'Si sales ahora perderás los cambios del mapa.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Salir sin guardar', style: 'destructive', onPress: () => go(next, params) },
    ]);
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (saving.current || dirty) {
        if (!saving.current) Alert.alert('Cambios sin guardar', 'Guarda los cambios o usa Volver para salir sin guardarlos.');
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [dirty]);

  function reload() {
    if (saving.current) return;
    const run = () => {
      setSaved(null); setHistory(editorHistory({ fields: null, elements: [], links: [] }));
      setError(''); setMessage(''); setConflict(false);
      setSelectedId(null); setNeedsPublish(false); setPickerTarget(null);
      setAttempt(value => value + 1);
    };
    if (!dirty) return run();
    Alert.alert('Recargar mapa', 'Se reemplazarán tus cambios por la última copia guardada.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Recargar', style: 'destructive', onPress: run },
    ]);
  }

  async function save() {
    if (saving.current || !saved || !fields || conflict || mapGestureActive) return;
    let document;
    try { document = editorDocument(saved.document, fields, elements); }
    catch (failure) { setError(failure.message); return; }
    saving.current = true; setBusy(true); setError(''); setMessage('');
    let stored = false;
    try {
      const result = await mapService.saveDraft({ branchId, accessToken, baseVersion: saved.version, document, links: currentLinks });
      if (!mounted.current) return;
      if (!sameMapDocument(document, result?.document) || !Number.isInteger(result?.version) || result.version < 0)
        throw new Error('Respuesta de guardado inválida');
      stored = true;
      setSaved(result);
      // Guardar no borra el historial local ni restaura una figura eliminada.
      setHistory(previous => ({ ...previous, group: null,
        present: { fields: areaFields(result.document), elements: result.document.elements, links: result.links || [] } }));
      setNeedsPublish(true);
      if (!result.links?.length || result.invalid_element_ids?.length) {
        setNeedsPublish(false);
        setMessage(result.invalid_element_ids?.length
          ? 'Cambios guardados, pero el mapa visible no cambió. Revisa los estantes que ya no están disponibles.'
          : 'Cambios guardados, pero el mapa visible no cambió. Asocia al menos una figura a un estante para actualizarlo.');
        return;
      }
      const published = await mapService.publish({ branchId, accessToken, baseVersion: result.version,
        basePublishedVersion: result.published_version ?? saved.published_version ?? 0 });
      if (!mounted.current) return;
      if (!Number.isInteger(published?.version) || !sameMapDocument(result.document, published.document))
        throw new Error('No se pudo confirmar la actualización');
      // Si la relectura falla, reintentar usa la versión pública ya confirmada.
      setSaved(previous => ({ ...previous, published_version: published.version }));
      const visible = await mapService.readPublished({ branchId, accessToken });
      if (!mounted.current) return;
      if (visible?.version !== published.version || !sameMapDocument(result.document, visible.document)
          || JSON.stringify(linksForElements(visible.links, visible.document.elements).map(link => [link.element_id, link.shelf_id]))
            !== JSON.stringify(linksForElements(result.links, result.document.elements).map(link => [link.element_id, link.shelf_id])))
        throw new Error('La consulta no confirmó el mapa guardado');
      setNeedsPublish(false);
      setMessage('Mapa guardado y actualizado.');
    } catch (failure) {
      if (mounted.current) {
        setError(stored
          ? failure?.status === 409
            ? 'Tus cambios están guardados, pero el mapa cambió en otra sesión. Recarga el mapa antes de continuar.'
            : 'Tus cambios están guardados, pero no pudimos confirmar el mapa visible. Pulsa Guardar para reintentar.'
          : mapDraftError(failure));
        if (failure?.status === 409) setConflict(true);
      }
    } finally {
      saving.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function edit(transform) {
    const group = gestureGroup.current;
    setHistory(previous => {
      const next = transform(previous.present);
      return changeEditor(previous, { ...next, links: linksForElements(next.links, next.elements) }, group);
    });
    setMessage(''); setError('');
  }

  function gestureActive(active) {
    gestureGroup.current = active ? ++nextGesture.current : null;
    setMapGestureActive(active);
  }

  function addElement(type, center = null) {
    if (saving.current || !preview.document || !canDraw) return;
    try {
      const element = elementForMap(preview.document, type, center);
      edit(previous => previous.elements.length < MAX_MAP_ELEMENTS
        ? { ...previous, elements: [...previous.elements, element] } : previous);
      setSelectedId(element.id);
      if (!center) setCanvasRevision(value => value + 1);
      setMode('move'); setMessage(''); setError('');
    } catch (failure) { setError(failure.message); }
  }

  function changeElement(id, patch) {
    if (saving.current || !canDraw) return;
    edit(previous => ({ ...previous,
      elements: previous.elements.map(element => element.id === id ? { ...element, ...patch } : element) }));
  }

  function moveElement(id, x, y) {
    if (saving.current || !preview.document) return;
    const element = preview.document.elements.find(item => item.id === id);
    if (element) changeElement(id, moveMapElement(preview.document, element, x, y));
  }

  function resizeElement(id, original, corner, dx, dy) {
    if (saving.current || !preview.document) return;
    changeElement(id, resizeMapCorner(preview.document, original, corner, dx, dy));
  }

  function rotateElement(id, degrees) {
    if (saving.current || mapGestureActive || !preview.document || !canDraw) return;
    const element = preview.document.elements.find(item => item.id === id);
    if (!element) return;
    try { changeElement(id, rotateMapElement(preview.document, element, degrees)); }
    catch (failure) { setError(failure.message); }
  }

  function duplicate(id = selectedId) {
    if (saving.current || !preview.document || !canDraw) return;
    const source = preview.document.elements.find(item => item.id === id);
    if (!source) return;
    try {
      const element = duplicateMapElement(preview.document, source);
      edit(previous => previous.elements.length < MAX_MAP_ELEMENTS
        ? { ...previous, elements: [...previous.elements, element] } : previous);
      setSelectedId(element.id); setCanvasRevision(value => value + 1);
    } catch (failure) { setError(failure.message); }
  }

  function remove(id) {
    if (saving.current || !canDraw || !elements.some(element => element.id === id)) return;
    Alert.alert('¿Eliminar esta figura?', 'Solo se quita del mapa. No se elimina el estante ni sus productos.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => {
        if (saving.current || !mounted.current) return;
        edit(previous => ({ ...previous, elements: previous.elements.filter(element => element.id !== id) }));
        setSelectedId(previous => previous === id ? null : previous);
      } },
    ]);
  }

  function travel(direction) {
    if (saving.current || mapGestureActive || mode === 'review') return;
    const next = travelEditor(history, direction);
    setHistory(next);
    if (!next.present.elements.some(element => element.id === selectedId))
      setSelectedId(next.present.elements.at(-1)?.id || null);
    setMessage(''); setError('');
  }

  function assignShelf(shelfId) {
    if (saving.current || mode !== 'associate' || !selected) return false;
    try {
      const nextLinks = associateMapShelf(currentLinks, selected.id, shelfId);
      edit(previous => ({ ...previous, links: nextLinks }));
      return true;
    } catch (failure) { setError(failure.message); return false; }
  }

  function selectElement(id) {
    setSelectedId(id);
    if (mode === 'associate') setPickerTarget(id);
  }

  function changeMode(next) {
    if (saving.current) return;
    setMode(next); setPickerTarget(null);
  }

  const selectionTools = selected && canDraw ? <FieldCard label="Nombre de la figura"
    value={String(selected.label ?? '')} editable={!busy}
    onChangeText={value => changeElement(selected.id, { label: value })} /> : null;
  const tools = <View style={S.section}>
        <Text style={S.detail}>{dirty || !saved?.document ? 'Cambios sin guardar' : 'Sin cambios locales'}</Text>
        <Text accessibilityRole="header" style={S.sectionTitle}>Herramientas</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Primary variant="light" disabled={busy || mapGestureActive || !history.past.length || mode === 'review'}
            onPress={() => travel('undo')}>Deshacer</Primary></View>
          <View style={{ flex: 1 }}><Primary variant="light" disabled={busy || mapGestureActive || !history.future.length || mode === 'review'}
            onPress={() => travel('redo')}>Rehacer</Primary></View>
        </View>
        {mode === 'associate' ? <View style={{ gap: 8 }}>
          <Text style={{ color: C.navy, fontWeight: '700', fontSize: 19 }}>Coloca tus estantes</Text>
          <Primary variant="light" disabled={busy} onPress={() => changeMode('move')}>Volver a dibujar</Primary>
        </View> : <>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Primary variant={mode === 'move' ? 'dark' : 'light'} disabled={busy}
            onPress={() => changeMode('move')}>Mover figuras</Primary></View>
          <View style={{ flex: 1 }}><Primary variant={mode === 'pan' ? 'dark' : 'light'} disabled={busy}
            onPress={() => changeMode('pan')}>Recorrer mapa</Primary></View>
        </View>
        <Primary variant="light" disabled={busy || !preview.document} onPress={() => {
          changeMode(mode === 'review' ? 'move' : 'review');
        }}>{mode === 'review' ? 'Volver a dibujar' : 'Revisar distribución'}</Primary>
        <Primary variant={mode === 'associate' ? 'dark' : 'light'} disabled={busy || !preview.document}
          onPress={() => changeMode('associate')}>Asociar estantes</Primary>
        </>}
        {mode === 'review' ? <Text style={S.detail}>Puedes recorrer el mapa sin modificar las figuras.</Text> : null}
  </View>;

  return <Screen go={leave} active="panel" scrollEnabled={!mapGestureActive}>
    <Head title="Editar mapa" subtitle={branchName} back="Tienda" onBack={() => leave('panel')} />
    <View style={S.section}>
      {!saved ? (error ? <Primary onPress={reload}>Reintentar</Primary> : <ActivityIndicator color={C.navy} />) : <>
        {preview.document ? <MapViewport document={preview.document} onGestureActive={gestureActive}
          selectedElementId={selectedId} onSelectElement={selectElement} onMoveElement={moveElement}
          onResizeElement={resizeElement} onAddElement={canDraw ? addElement : undefined}
          onRemoveElement={canDraw ? remove : undefined} onDuplicateElement={canDraw ? duplicate : undefined}
          onRotateElement={canDraw ? rotateElement : undefined} rotationError={error}
          mode={mode === 'associate' ? 'review' : mode} disabled={busy} resetKey={canvasRevision}
          tools={tools} selectionTools={selectionTools}
          mapFirst compact={mode === 'associate'} />
          : <><Info title="Revisa el tamaño del área o de la figura">{preview.error}</Info>{selectionTools}{tools}</>}
      </>}
      {error ? <Info title="No pudimos completar la acción">{error}</Info> : null}
      {conflict ? <Primary variant="light" disabled={busy} onPress={reload}>Recargar mapa</Primary> : null}
      {message ? <Info title="Guardado">{message}</Info> : null}
      {saved ? <>
        {mode === 'associate' ? <MapAssociations key={branchId} branchId={branchId} accessToken={accessToken}
            elements={elements} links={currentLinks} selectedId={selectedId} onAssign={assignShelf}
            pickerTarget={pickerTarget} onOpenPicker={setPickerTarget} onClosePicker={() => setPickerTarget(null)}
            onOpenShelves={shelfId => leave('shelves', shelfId ? { shelfId } : undefined)} disabled={busy} /> : null}
        {mode !== 'associate' ? <>
        <MapDisclosure title="Configuración del plano" disabled={busy} forceOpen={Boolean(preview.error)}>
        <Text style={S.detail}>Ancho y largo indican la proporción, no medidas reales del local.</Text>
        <FieldCard label="Ancho del área" value={fields.width} keyboardType="decimal-pad" editable={!busy && canDraw}
          onChangeText={width => { if (!saving.current && canDraw) edit(previous => ({ ...previous, fields: { ...previous.fields, width } })); }} />
        <FieldCard label="Largo del área" value={fields.height} keyboardType="decimal-pad" editable={!busy && canDraw}
          onChangeText={height => { if (!saving.current && canDraw) edit(previous => ({ ...previous, fields: { ...previous.fields, height } })); }} />
        </MapDisclosure>
        </> : null}
        <Primary onPress={save} loading={busy}
          disabled={conflict || mapGestureActive || !preview.document || (!dirty && saved.document !== null && !needsPublish)}>Guardar</Primary>
        <Text style={S.detail}>Guardar actualiza el mapa visible si tiene al menos un estante asociado.</Text>
        <Primary variant="light" disabled={busy} onPress={() => leave('map-published')}>Ver mapa</Primary>
      </> : null}
    </View>
  </Screen>;
}
