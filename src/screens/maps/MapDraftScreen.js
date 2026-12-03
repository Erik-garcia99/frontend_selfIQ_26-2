import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Text, View } from 'react-native';
import { Screen, Head, Info, FieldCard, Primary } from '../../components/layout';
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

export default function MapDraftScreen({ go }) {
  const { user, accessToken } = useAuth();
  const { branchId, branches } = useDevices();
  const branch = branches.find(item => item.id === branchId);
  if (!canEditMap(user)) return <Screen go={go} active="panel"><Head title="Mapa del local" /><Info>No tienes permiso para editar el mapa.</Info></Screen>;
  if (!branchId) return <Screen go={go} active="panel"><Head title="Mapa del local" back="Panel" onBack={() => go('panel')} /><Info>Selecciona una sucursal en el Panel para preparar su mapa.</Info></Screen>;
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
  const [removeId, setRemoveId] = useState(null);
  const [canvasRevision, setCanvasRevision] = useState(0);
  const [confirmPublish, setConfirmPublish] = useState(false);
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
      setError(''); setConflict(false); setSelectedId(null); setRemoveId(null);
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
      setSelectedId(null); setRemoveId(null); setConfirmPublish(false); setPickerTarget(null);
      setAttempt(value => value + 1);
    };
    if (!dirty) return run();
    Alert.alert('Recargar borrador', 'Se reemplazarán tus cambios por la última versión guardada.', [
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
    try {
      const result = await mapService.saveDraft({ branchId, accessToken, baseVersion: saved.version, document, links: currentLinks });
      if (!mounted.current) return;
      setSaved(result);
      // Guardar no borra el historial local ni restaura una figura eliminada.
      setHistory(previous => ({ ...previous, group: null,
        present: { fields: areaFields(result.document), elements: result.document.elements, links: result.links || [] } }));
      setMessage('Borrador guardado. El mapa publicado no cambió.');
    } catch (failure) {
      if (mounted.current) {
        setError(mapDraftError(failure));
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
    setMessage(''); setError(''); setRemoveId(null); setConfirmPublish(false);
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
      setMode('move'); setMessage(''); setError(''); setRemoveId(null);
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

  function duplicate() {
    if (saving.current || !preview.document || !selected || !canDraw) return;
    try {
      const element = duplicateMapElement(preview.document,
        preview.document.elements.find(item => item.id === selected.id));
      edit(previous => ({ ...previous, elements: [...previous.elements, element] }));
      setSelectedId(element.id); setCanvasRevision(value => value + 1);
    } catch (failure) { setError(failure.message); }
  }

  function travel(direction) {
    if (saving.current || mapGestureActive || mode === 'review') return;
    const next = travelEditor(history, direction);
    setHistory(next);
    if (!next.present.elements.some(element => element.id === selectedId))
      setSelectedId(next.present.elements.at(-1)?.id || null);
    setRemoveId(null); setMessage(''); setError('');
    setConfirmPublish(false);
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
    setSelectedId(id); setRemoveId(null);
    if (mode === 'associate') setPickerTarget(id);
  }

  function changeMode(next) {
    if (saving.current) return;
    setMode(next); setRemoveId(null); setConfirmPublish(false); setPickerTarget(null);
  }

  async function publish() {
    if (saving.current || !saved?.document || dirty || conflict || !currentLinks.length || mode !== 'associate') return;
    saving.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const result = await mapService.publish({ branchId, accessToken, baseVersion: saved.version,
        basePublishedVersion: saved.published_version || 0 });
      if (!mounted.current) return;
      setSaved(previous => ({ ...previous, published_version: result.version }));
      setConfirmPublish(false);
      setMessage(`Mapa publicado (versión ${result.version}). El personal y los clientes ya pueden consultar esta copia.`);
    } catch (failure) {
      if (mounted.current) {
        setError(mapDraftError(failure));
        if (failure?.status === 409) setConflict(true);
      }
    } finally {
      saving.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return <Screen go={leave} active="panel" scrollEnabled={!mapGestureActive}>
    <Head title="Mapa del local" subtitle={branchName || 'Sucursal seleccionada'} back="Panel" onBack={() => leave('panel')} />
    <View style={{ gap: 16, paddingTop: 20 }}>
      <Text style={{ color: C.muted }}>Estás editando el borrador privado. Solo Publicar mapa cambia lo que ve el personal y los clientes.</Text>
      {error ? <Info title="No pudimos completar la acción">{error}</Info> : null}
      {message ? <Info title="Guardado">{message}</Info> : null}
      {!saved ? (error ? <Primary onPress={reload}>Reintentar</Primary> : <ActivityIndicator color={C.navy} />) : <>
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
          onPress={() => changeMode('associate')}>Asociar y publicar</Primary>
        </>}
        {mode === 'review' ? <Info>Vista de revisión: puedes recorrer y seleccionar figuras, pero no modificarlas. Sigue siendo un borrador privado.</Info> : null}
        {preview.document ? <MapViewport document={preview.document} onGestureActive={gestureActive}
          selectedElementId={selectedId} onSelectElement={selectElement} onMoveElement={moveElement}
          onResizeElement={resizeElement} onAddElement={canDraw ? addElement : undefined}
          onRotateElement={canDraw ? rotateElement : undefined} rotationError={error}
          mode={mode === 'associate' ? 'review' : mode} disabled={busy} resetKey={canvasRevision}
          compact={mode === 'associate'}>
          {mode === 'associate' ? <MapAssociations key={branchId} branchId={branchId} accessToken={accessToken}
            elements={elements} links={currentLinks} selectedId={selectedId} onAssign={assignShelf}
            pickerTarget={pickerTarget} onOpenPicker={setPickerTarget} onClosePicker={() => setPickerTarget(null)}
            onOpenShelves={shelfId => leave('shelves', shelfId ? { shelfId } : undefined)} disabled={busy} /> : null}
        </MapViewport>
          : <Info title="Revisa el tamaño del área o de la figura">{preview.error}</Info>}
        {selected && canDraw ? <>
          <Text style={{ color: C.navy, fontWeight: '700' }}>Ajustar figura seleccionada</Text>
          <Info>Los tamaños y posiciones son relativos. El giro va de 0 a menos de 360 grados. Los cambios se guardan al pulsar Guardar borrador.</Info>
          {[['label', 'Nombre de la figura'], ['x', 'Posición horizontal'], ['y', 'Posición vertical'],
            ['width', 'Ancho de la figura'], ['height', 'Largo de la figura'], ['rotation', 'Giro (grados)']].map(([name, label]) =>
            <FieldCard key={name} label={label} value={String(selected[name] ?? '')}
              keyboardType={name === 'label' ? 'default' : 'decimal-pad'} editable={!busy}
              onChangeText={value => changeElement(selected.id, { [name]: value })} />)}
          <Primary variant="light" disabled={busy || !preview.document || elements.length >= MAX_MAP_ELEMENTS}
            onPress={duplicate}>Duplicar figura</Primary>
          <Primary variant="light" disabled={busy} onPress={() => setRemoveId(selected.id)}>Quitar figura</Primary>
        </> : null}
        {removeId && elements.some(element => element.id === removeId) ? <Info title="¿Quitar esta figura del borrador?">
          <Text>Se quitará solo la figura del mapa. No se elimina ningún estante, producto o equipo.</Text>
          <Primary variant="danger" disabled={busy} onPress={() => {
            if (saving.current) return;
            edit(previous => ({ ...previous, elements: previous.elements.filter(element => element.id !== removeId) }));
            if (selectedId === removeId) setSelectedId(null);
            setRemoveId(null); setMessage(''); setError('');
          }}>Confirmar eliminación</Primary>
          <Primary variant="light" disabled={busy} onPress={() => setRemoveId(null)}>Conservar figura</Primary>
        </Info> : null}
        {mode === 'associate' ? <>
          <Text style={{ color: C.navy, fontWeight: '700', fontSize: 18 }}>Cuando termines</Text>
          <Primary onPress={save} loading={busy} disabled={conflict || mapGestureActive || !preview.document || (!dirty && saved.document !== null)}>Guardar borrador</Primary>
          <Text style={{ color: C.muted }}>{!saved.document ? 'Guarda el borrador para conservarlo.' : dirty ? 'Guarda tus cambios antes de publicar.' : 'Cambios guardados.'} Publicar hará visible esta distribución para personal y clientes.</Text>
          {saved.invalid_element_ids?.length ? <Info>Hay estantes que ya no están disponibles. Cambia o quita esas asociaciones y guarda.</Info> : null}
          {!currentLinks.length ? <Text style={{ color: C.muted }}>Elige al menos un estante para poder publicar.</Text> : null}
          <Primary disabled={busy || dirty || conflict || !currentLinks.length || Boolean(saved.invalid_element_ids?.length)}
            onPress={() => setConfirmPublish(true)}>Publicar mapa</Primary>
          {confirmPublish ? <Info title="¿Publicar esta distribución?">
            <Text>Se reemplazará el mapa publicado por la versión guardada del borrador. Tus próximas ediciones seguirán siendo privadas hasta volver a publicar.</Text>
            <Primary disabled={busy} onPress={publish}>Confirmar publicación</Primary>
            <Primary variant="light" disabled={busy} onPress={() => setConfirmPublish(false)}>Cancelar publicación</Primary>
          </Info> : null}
        </> : null}
        <Primary variant="light" disabled={busy} onPress={() => leave('map-published')}>Ver mapa publicado</Primary>
        {mode !== 'associate' ? <>
        <Info title="Prepara el área">Ajusta el ancho y el largo al tanteo. No necesitas medir el local: estos tamaños solo indican su proporción. La vista previa cambia al escribir; guarda para conservar los cambios.</Info>
        <FieldCard label="Ancho del área" value={fields.width} keyboardType="decimal-pad" editable={!busy && canDraw}
          onChangeText={width => { if (!saving.current && canDraw) edit(previous => ({ ...previous, fields: { ...previous.fields, width } })); }} />
        <FieldCard label="Largo del área" value={fields.height} keyboardType="decimal-pad" editable={!busy && canDraw}
          onChangeText={height => { if (!saving.current && canDraw) edit(previous => ({ ...previous, fields: { ...previous.fields, height } })); }} />
        <Text style={{ color: C.muted }}>Versión del borrador: {saved.version} · Figuras en edición: {elements.length}</Text>
        <Primary onPress={save} loading={busy} disabled={conflict || mapGestureActive || !preview.document || (!dirty && saved.document !== null)}>Guardar borrador</Primary>
        </> : null}
        <Primary variant="light" disabled={busy} onPress={reload}>Recargar versión guardada</Primary>
      </>}
    </View>
  </Screen>;
}
