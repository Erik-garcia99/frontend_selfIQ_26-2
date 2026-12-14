import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Text, View } from 'react-native';
import { Info, Primary } from '../layout';
import { mapService } from '../../services/mapService';
import { colors as C } from '../../theme/colors';
import MapViewport from './MapViewport';
import MapSheet from './MapSheet';
import { MapDisclosure } from './MapUI';
import { mapStyles as S } from '../../theme/maps';

export default function PublishedMap(props) {
  return <PublishedMapContent key={`${props.branchId}:${props.accessToken}:${props.refreshKey ?? 0}`} {...props} />;
}

export function PublishedMapContent({ branchId, accessToken, onGestureActive, highlightedShelfId, appearance }) {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [sheetShelfId, setSheetShelfId] = useState(null);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    setTouched(false); setSelectedId(null); setSheetShelfId(null);
  }, [branchId, highlightedShelfId]);
  useEffect(() => {
    let active = true;
    mapService.readPublished({ branchId, accessToken }).then(data => {
      if (active) setState({ loading: false, data, error: '' });
    }).catch(error => {
      if (active) setState({ loading: false, data: null,
        error: error.message || 'No se pudo cargar el mapa publicado.' });
    });
    return () => { active = false; };
  }, [branchId, accessToken, attempt]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', value => {
      if (value === 'active') {
        setState(previous => ({ ...previous, loading: true, error: '' }));
        setAttempt(previous => previous + 1);
      }
    });
    return () => subscription.remove();
  }, []);
  const reload = () => {
    setState(previous => ({ ...previous, loading: true, error: '' }));
    setAttempt(value => value + 1);
  };
  const { data } = state;
  const highlighted = data?.links?.find(link => link.shelf_id === highlightedShelfId)?.element_id;
  // Tras un toque del usuario manda su selección, no el resaltado anterior.
  const activeId = touched ? selectedId : (selectedId || highlighted);
  const selected = data?.links?.find(link => link.element_id === activeId);
  // Un producto puede estar asociado a un estante que aún no se colocó en el
  // croquis: no se resalta otra figura y se explica la ausencia.
  const missingHighlight = Boolean(highlightedShelfId && data?.document && !highlighted);
  // Misma consulta compacta para personal y cliente; solo cambia el marco de
  // la pantalla. La composición antigua sigue disponible sin esta opción.
  const customer = appearance === 'customer';
  if (appearance === 'staff' || customer) return <View style={S.section}>
    {state.loading ? <ActivityIndicator color={C.navy} /> : state.error ? <Info>{state.error}</Info>
      : !data?.document ? <Info>Esta sucursal todavía no tiene un mapa publicado. Puedes consultar sus estantes.</Info>
      : <>
        <MapViewport document={data.document} mode="pan" mapFirst compact
          selectedElementId={activeId || null}
          onSelectElement={id => { setTouched(true); setSelectedId(id || null); setSheetShelfId(null); }}
          onGestureActive={onGestureActive} />
        {data.status === 'needs_update' ? <Info title="El mapa necesita actualización">
          Algunos estantes ya no están disponibles. Sus ubicaciones no se ofrecen.
        </Info> : null}
        {missingHighlight ? <Info title="Este estante no está en el plano">
          {customer ? 'Consulta su ubicación en la lista de estantes.' : 'Consulta su ubicación en Estantes.'}
        </Info> : null}
        {selected ? <View style={S.selection}>
          <Text accessibilityRole="header" style={S.sectionTitle}>{selected.shelf_name}</Text>
          <Primary variant="light" onPress={() => setSheetShelfId(selected.shelf_id)}>Ver productos del estante</Primary>
        </View> : <Text style={S.detail}>Toca un estante para consultar sus productos.</Text>}
        {sheetShelfId ? <>
          <MapSheet key={sheetShelfId} branchId={branchId} accessToken={accessToken} shelfId={sheetShelfId} />
          <Primary variant="light" onPress={() => setSheetShelfId(null)}>Cerrar ficha</Primary>
        </> : null}
        {/* El cliente ya tiene la lista paginada de estantes debajo del plano. */}
        {!customer ? <MapDisclosure title="Estantes en el plano">
          {data.links?.length ? data.links.map(link => <Primary key={link.element_id} variant="light"
            onPress={() => { setTouched(true); setSelectedId(link.element_id); setSheetShelfId(null); }}>
            {link.shelf_name}
          </Primary>) : <Text style={S.detail}>No hay estantes disponibles asociados a este plano.</Text>}
        </MapDisclosure> : null}
      </>}
    <Primary variant="light" disabled={state.loading} onPress={reload}>{state.error ? 'Reintentar' : 'Actualizar mapa'}</Primary>
  </View>;
  return <View style={{ gap: 12, marginTop: 16 }}>
    <Text style={{ color: C.navy, fontWeight: '700', fontSize: 17 }}>Mapa publicado</Text>
    {state.loading ? <ActivityIndicator color={C.navy} /> : state.error ? <Info>{state.error}</Info>
      : !data?.document ? <Info>Esta sucursal todavía no tiene un mapa publicado. Puedes seguir usando la lista de estantes.</Info>
      : <>
        <Text style={{ color: C.muted }}>Versión publicada: {data.version}</Text>
        {data.status === 'needs_update' ? <Info title="El mapa necesita actualización">Algunos estantes ya no están disponibles. El croquis se conserva para orientarte, pero esas ubicaciones no se ofrecen.</Info> : null}
        {missingHighlight ? <Info title="Este estante no está en el plano">
          El producto pertenece a un estante registrado, pero ese estante todavía no aparece en el croquis publicado. Puedes buscarlo en la lista de estantes.
        </Info> : null}
        <MapViewport document={data.document} mode="pan" selectedElementId={activeId || null}
          onSelectElement={id => { setTouched(true); setSelectedId(id || null); setSheetShelfId(null); }}
          onGestureActive={onGestureActive} />
        {selected ? <Info title="Estante seleccionado">{selected.shelf_name}</Info> : null}
        {selected ? <Primary variant="light" onPress={() => setSheetShelfId(selected.shelf_id)}>
          Ver productos del estante
        </Primary> : null}
        {sheetShelfId ? <>
          <MapSheet key={sheetShelfId} branchId={branchId} accessToken={accessToken}
            shelfId={sheetShelfId} />
          <Primary variant="light" onPress={() => setSheetShelfId(null)}>Cerrar ficha</Primary>
        </> : null}
        {data.links?.length ? <View style={{ gap: 8 }}>
          <Text style={{ color: C.navy, fontWeight: '700' }}>Estantes colocados</Text>
          {data.links.map(link => <Primary key={link.element_id} variant="light"
            onPress={() => { setTouched(true); setSelectedId(link.element_id); setSheetShelfId(null); }}>
            {link.shelf_name}</Primary>)}
        </View> : <Info>Actualmente no hay estantes disponibles asociados a este croquis.</Info>}
      </>}
    <Primary variant="light" disabled={state.loading} onPress={reload}>Actualizar mapa publicado</Primary>
  </View>;
}
