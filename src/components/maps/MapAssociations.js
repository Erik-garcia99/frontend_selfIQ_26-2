import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Info, Primary } from '../layout';
import { deviceAdapter } from '../../services/deviceAdapter';
import { colors as C } from '../../theme/colors';
import { useSafeInsets } from '../safeArea';

// Solo reconoce estantes existentes. No crea productos ni modifica hardware.
export default function MapAssociations({ branchId, accessToken, elements, links, selectedId, onAssign,
  onOpenShelves, pickerTarget, onOpenPicker, onClosePicker, disabled = false }) {
  const [state, setState] = useState({ loading: true, shelves: [], error: '' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    deviceAdapter.listShelves({ branchId, accessToken }).then(shelves => {
      if (active) setState({ loading: false, shelves, error: '' });
    }).catch(error => {
      if (active) setState({ loading: false, shelves: [], error: error.message || 'No se pudieron cargar los estantes.' });
    });
    return () => { active = false; };
  }, [branchId, accessToken, attempt]);
  const refresh = () => {
    setState(previous => ({ ...previous, loading: true, error: '' }));
    setAttempt(value => value + 1);
  };
  const selected = elements.find(element => element.id === selectedId);
  const link = links.find(item => item.element_id === selectedId);
  const shelf = state.shelves.find(item => item.id === link?.shelf_id);
  const placed = new Set(links.map(item => item.shelf_id));
  const missing = !state.loading && !state.error ? links.filter(item => !state.shelves.some(shelf => shelf.id === item.shelf_id)) : [];
  return <View style={S.summary}>
    {!selected ? <>
      <Text style={S.title}>Toca una figura del mapa</Text>
      <Text style={S.copy}>Después elige el estante que va en ese lugar.</Text>
    </> : <>
      <Text style={S.eyebrow}>FIGURA SELECCIONADA</Text>
      <Text style={S.title}>{selected.label || 'Figura sin nombre'}</Text>
      {state.loading ? <ActivityIndicator color={C.navy} />
        : state.error ? <Text style={S.warning}>{state.error}</Text>
        : <Text accessibilityLiveRegion="polite" style={shelf ? S.assigned : S.copy}>
          {shelf ? `✓ ${shelf.name}` : link ? 'El estante elegido ya no está disponible' : 'Todavía sin estante'}
        </Text>}
      <Primary disabled={disabled} onPress={() => onOpenPicker(selectedId)}>
        {link ? 'Cambiar estante' : 'Elegir estante'}
      </Primary>
      {!link ? <Text style={S.copy}>¿Es una pared, puerta u otra referencia? Puedes dejarla sin estante.</Text> : null}
    </>}
    {!state.loading && !state.error ? <Text style={S.copy}>
      {state.shelves.filter(item => !placed.has(item.id)).length} estantes por colocar
      {missing.length ? ` · ${missing.length} asociaciones por corregir` : ''}
    </Text> : null}
    {selected && pickerTarget === selectedId ? <ShelfPicker key={selectedId}
      branchId={branchId} accessToken={accessToken} elements={elements} links={links}
      selectedId={selectedId} state={state} onAssign={onAssign} onClose={onClosePicker}
      onRefresh={refresh} onOpenShelves={onOpenShelves} disabled={disabled} /> : null}
  </View>;
}

// Una elección coloca el estante. El contenido es una consulta opcional.
export function ShelfPicker({ branchId, accessToken, elements, links, selectedId, state,
  onAssign, onClose, onRefresh, onOpenShelves, disabled = false }) {
  const insets = useSafeInsets();
  const [query, setQuery] = useState('');
  const [detailRequest, setDetailRequest] = useState(null);
  const [detail, setDetail] = useState({ loading: false, data: null, error: '' });
  const selected = elements.find(element => element.id === selectedId);
  useEffect(() => {
    if (!detailRequest) return;
    let active = true;
    deviceAdapter.readShelf({ branchId, accessToken, shelfId: detailRequest.id }).then(data => {
      if (active) setDetail({ loading: false, data, error: '' });
    }).catch(error => {
      if (active) setDetail({ loading: false, data: null, error: error.message || 'No se pudo cargar el contenido.' });
    });
    return () => { active = false; };
  }, [branchId, accessToken, detailRequest]);
  const choose = shelfId => {
    if (disabled || !selected) return;
    if (shelfId && (state.loading || state.error
      || links.some(link => link.shelf_id === shelfId && link.element_id !== selectedId))) return;
    if (onAssign(shelfId) !== false) onClose();
  };
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const needle = normalize(query.trim());
  const filtered = state.shelves.filter(shelf => normalize(`${shelf.name} ${shelf.location || ''}`).includes(needle));
  const showDetail = id => {
    if (disabled) return;
    if (detailRequest?.id === id && !detail.error) { setDetailRequest(null); return; }
    setDetail({ loading: true, data: null, error: '' });
    setDetailRequest({ id });
  };
  return <Modal transparent animationType="slide" visible onRequestClose={onClose}>
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={insets.top} style={S.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar selección de estante"
        onPress={onClose} style={StyleSheet.absoluteFill} />
      <View style={S.sheet} accessibilityViewIsModal>
        <View style={S.heading}>
          <View style={{ flex: 1 }}>
            <Text style={S.title}>¿Qué estante va aquí?</Text>
            <Text style={S.copy}>{selected?.label || 'Figura seleccionada'}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar selector"
            onPress={onClose} style={S.iconButton}><Text style={S.close}>×</Text></Pressable>
        </View>
        <TextInput accessibilityLabel="Buscar estante" placeholder="Buscar por nombre o ubicación"
          placeholderTextColor={C.muted} value={query} onChangeText={setQuery}
          autoCorrect={false} autoCapitalize="none" editable={!disabled} style={S.search} />
        <ScrollView style={S.list} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
          {state.loading ? <ActivityIndicator color={C.navy} /> : state.error ? <Info>{state.error}</Info>
            : !state.shelves.length ? <Info>No hay estantes disponibles. Crea uno en Estantes para colocarlo aquí.</Info>
            : !filtered.length ? <Text style={S.copy}>No encontramos ese estante. Prueba otro nombre.</Text>
            : filtered.map(shelf => {
              const used = links.find(link => link.shelf_id === shelf.id && link.element_id !== selectedId);
              const current = links.some(link => link.shelf_id === shelf.id && link.element_id === selectedId);
              return <View key={shelf.id} style={[S.row, current && S.currentRow]}>
                <View style={S.heading}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Elegir ${shelf.name}`}
                    accessibilityState={{ disabled: disabled || Boolean(used), selected: current }}
                    disabled={disabled || Boolean(used)} onPress={() => choose(shelf.id)} style={S.shelfButton}>
                    <Text style={S.shelfName}>{shelf.name}</Text>
                    {shelf.location ? <Text style={S.copy}>{shelf.location}</Text> : null}
                    <Text style={current ? S.assigned : S.copy}>{used
                      ? `Ya está en ${elements.find(element => element.id === used.element_id)?.label || 'otra figura'}`
                      : current ? '✓ Elegido para esta figura' : 'Toca para colocarlo aquí'}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Ver contenido de ${shelf.name}`}
                    disabled={disabled} onPress={() => showDetail(shelf.id)} style={S.iconButton}>
                    <Text style={S.detailIcon}>ⓘ</Text>
                  </Pressable>
                </View>
                {detailRequest?.id === shelf.id ? <View style={S.detail}>
                  {detail.loading ? <ActivityIndicator color={C.navy} /> : detail.error
                    ? <><Text style={S.warning}>{detail.error}</Text><Primary variant="light" onPress={() => showDetail(shelf.id)}>Reintentar contenido</Primary></>
                    : <>
                      <Text style={S.copy}>Productos: {detail.data?.products?.map(product => `${product.name}${product.active === false ? ' (inactivo)' : ''}`).join(', ') || 'Ninguno'}</Text>
                      <Text style={S.copy}>Cámara: {detail.data?.cameraName || 'Sin cámara'}</Text>
                      <Text style={S.copy}>Luces: {detail.data?.lights?.map(light => `${light.name}${light.products?.length ? ` (${light.products.map(product => product.name).join(', ')})` : ''}`).join(', ') || 'Sin luces'}</Text>
                    </>}
                </View> : null}
              </View>;
            })}
          <Primary variant="light" disabled={disabled} onPress={() => choose(null)}>Dejar sin estante</Primary>
          <Text style={S.copy}>Solo cambia la ubicación en el mapa. No se borra ningún estante ni se cambian productos o equipos.</Text>
        </ScrollView>
        <View style={S.heading}>
          <Pressable accessibilityRole="button" disabled={disabled || state.loading} onPress={() => {
            setDetailRequest(null); setDetail({ loading: false, data: null, error: '' }); onRefresh();
          }} style={S.textButton}>
            <Text style={S.link}>Actualizar lista</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={disabled} onPress={() => { onClose(); onOpenShelves(); }} style={S.textButton}>
            <Text style={S.link}>Crear un estante</Text>
          </Pressable>
          {detailRequest?.id ? <Pressable accessibilityRole="button" accessibilityLabel="Elegir productos de este estante"
            disabled={disabled} onPress={() => { onClose(); onOpenShelves(detailRequest.id); }} style={S.textButton}>
            <Text style={S.link}>Elegir productos de este estante</Text>
          </Pressable> : null}
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const S = StyleSheet.create({
  summary: { gap: 10, backgroundColor: C.field, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: C.border },
  title: { color: C.navy, fontWeight: '700', fontSize: 19 },
  eyebrow: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  copy: { color: C.muted, fontSize: 14, lineHeight: 20 },
  assigned: { color: '#006b65', fontSize: 15, fontWeight: '700' },
  warning: { color: C.danger, fontSize: 14, lineHeight: 20 },
  overlay: { flex: 1, backgroundColor: C.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.field, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 28, gap: 14, maxHeight: '90%' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  close: { color: C.navy, fontSize: 30 },
  detailIcon: { color: C.link, fontSize: 24 },
  search: { minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 12, fontSize: 16, color: C.navy },
  list: { flexShrink: 1, maxHeight: 360 },
  row: { borderWidth: 1, borderColor: C.border, borderRadius: 12, overflow: 'hidden' },
  currentRow: { borderColor: '#006b65', backgroundColor: '#eef8f5' },
  shelfButton: { flex: 1, minHeight: 64, padding: 12, gap: 3 },
  shelfName: { color: C.navy, fontSize: 16, fontWeight: '700' },
  detail: { padding: 12, gap: 8, borderTopWidth: 1, borderColor: C.border },
  textButton: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  link: { color: C.link, fontSize: 14, fontWeight: '700' },
});
