import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Info, Primary } from '../layout';
import { mapService } from '../../services/mapService';
import { confirmGuideRequest, createGuideRequest, cancelGuideRequest, getGuideRequest,
  guideMessage, GUIDE_TERMINAL } from '../../services/guideService';
import { homeTokens as T } from '../../theme/home';
import { useSafeInsets } from '../safeArea';

// E5: lectura agregada del estante seleccionado. E6: guía LED desde la ficha,
// reutilizando el contrato y los estados existentes. Aquí no se piden GPIO,
// nodo ni canal, y no se dispara la prueba de hardware.
const POLL_MS = 1500;

function guideError(failure) {
  if (failure?.status === 409 || failure?.code === 'guide_channel_busy')
    return 'La luz de este estante está en uso. Inténtalo en unos segundos.';
  return failure?.message || 'No se pudo iniciar la guía luminosa.';
}

export default function MapSheet({ branchId, accessToken, shelfId }) {
  const insets = useSafeInsets();
  const [state, setState] = useState({ loading: true, sheet: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [guide, setGuide] = useState(null);
  const pollRef = useRef(null);
  const countdownRef = useRef(null);

  function stopGuideTimers() {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    if (countdownRef.current) { clearInterval(countdownRef.current); countdownRef.current = null; }
  }
  useEffect(() => () => stopGuideTimers(), []);

  useEffect(() => {
    let active = true;
    mapService.readSheets({ branchId, accessToken, shelfId }).then(result => {
      if (active) setState({ loading: false, sheet: result?.items?.[0] || null, error: '' });
    }).catch(error => {
      if (active) setState({ loading: false, sheet: null,
        error: error.message || 'No se pudo cargar la ficha del estante.' });
    });
    return () => { active = false; };
  }, [branchId, accessToken, shelfId, attempt]);

  const refresh = () => {
    setState(previous => ({ ...previous, loading: true, error: '' }));
    setAttempt(value => value + 1);
  };

  async function startGuide(product) {
    stopGuideTimers();
    setGuide({ product, loading: true, error: '', state: null, timeLeft: 60 });
    try {
      const initial = await createGuideRequest({ branchId, productId: product.id, accessToken });
      setGuide(previous => previous ? { ...previous, loading: false, state: initial } : previous);
      if (initial?.id) {
        pollRef.current = setInterval(async () => {
          try {
            const current = await getGuideRequest({ branchId, requestId: initial.id, accessToken });
            setGuide(previous => previous ? { ...previous, state: current } : previous);
            if (GUIDE_TERMINAL.has(current.status)) stopGuideTimers();
          } catch { /* un tick fallido no cambia la guía */ }
        }, POLL_MS);
        countdownRef.current = setInterval(() => {
          setGuide(previous => previous && previous.timeLeft > 0
            ? { ...previous, timeLeft: previous.timeLeft - 1 } : previous);
        }, 1000);
      }
    } catch (failure) {
      stopGuideTimers();
      setGuide(previous => previous ? { ...previous, loading: false, error: guideError(failure) } : previous);
    }
  }

  function closeGuide() {
    stopGuideTimers();
    setGuide(null);
  }

  async function finishGuide(action) {
    const requestId = guide?.state?.id;
    stopGuideTimers();
    try {
      if (requestId) {
        await action({ branchId, requestId, accessToken });
      }
    } catch { /* se cierra igual; el backend expira la solicitud */ }
    closeGuide();
  }

  const sheet = state.sheet;
  return <View style={S.wrap}>
    <Text style={S.title}>Productos del estante</Text>
    {state.loading ? <ActivityIndicator color={T.primary} />
      : state.error ? <Info>{state.error}</Info>
      : !sheet ? <Info>La ubicación ya no está disponible.</Info>
      : <>
        <Text style={S.shelf}>{sheet.shelf_name}</Text>
        {sheet.location ? <Text style={S.copy}>{sheet.location}</Text> : null}
        <Info title={sheet.camera_note}>La disponibilidad se muestra solo si hay una medición reciente.</Info>
        <Text style={S.copy}>{sheet.guide_note}</Text>
        {sheet.products?.length ? sheet.products.map(product => <View key={`${product.id}:${product.zone || ''}`} style={S.row}>
          <Text style={S.name}>{product.zone ? `${product.name} · ${product.zone}` : product.name}</Text>
          <Text accessibilityLiveRegion="polite" style={S.status}>{product.availability_label}</Text>
          {product.occupancy_pct !== null && product.occupancy_pct !== undefined
            ? <Text style={S.copy}>Ocupación: {product.occupancy_pct} %</Text> : null}
          {product.has_guide ? <Pressable accessibilityRole="button"
            accessibilityLabel={`Guiar con luz LED a ${product.name}`} disabled={!!guide}
            onPress={() => startGuide(product)} style={S.linkButton}>
            <Text style={S.link}>Guiar con luz LED</Text>
          </Pressable> : <Text style={S.copy}>Sin guía LED</Text>}
        </View>) : <Info>Este estante todavía no tiene productos asociados.</Info>}
        {sheet.guide_channels?.length ? <Text style={S.copy}>
          Canales de guía: {sheet.guide_channels.map(channel => channel.name).join(', ')}
        </Text> : null}
      </>}
    <Primary variant="light" disabled={state.loading} onPress={refresh}>Actualizar ficha</Primary>

    <Modal visible={!!guide} transparent animationType="slide" onRequestClose={closeGuide}>
      <View style={S.overlay}>
        <View style={S.modal} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={[S.modalContent, { paddingBottom: 24 + insets.bottom }]}>
          <Text style={S.title}>Guía LED</Text>
          <Text style={S.shelf}>{guide?.product?.name || 'Producto'}</Text>
          {guide?.error ? <Info>{guide.error}</Info>
            : guide?.loading ? <ActivityIndicator color={T.primary} />
            : <>
              <Text accessibilityLiveRegion="polite" style={S.status}>{guideMessage(guide?.state)}</Text>
              {guide?.state?.shelf_name ? <Text style={S.copy}>Dirígete a: {guide.state.shelf_name}</Text> : null}
              <Text style={S.copy}>Tiempo restante: {guide?.timeLeft ?? 60} s</Text>
              <Primary onPress={() => finishGuide(confirmGuideRequest)}>Ya lo encontré</Primary>
              <Primary variant="light" onPress={() => finishGuide(cancelGuideRequest)}>Cancelar guía</Primary>
            </>}
          <Primary variant="light" onPress={closeGuide}>Cerrar</Primary>
          </ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}

const S = StyleSheet.create({
  wrap: { gap: 16, marginTop: 8 },
  title: { color: T.text, fontWeight: '600', fontSize: 18, lineHeight: 24 },
  shelf: { color: T.text, fontWeight: '600', fontSize: 16 },
  copy: { color: T.secondary, fontSize: 14, lineHeight: 20 },
  row: { gap: 8, padding: 16, borderRadius: 20, backgroundColor: T.background },
  name: { color: T.text, fontSize: 16, fontWeight: '600' },
  status: { color: T.secondary, fontSize: 14, lineHeight: 20 },
  linkButton: { minHeight: 48, justifyContent: 'center' },
  link: { color: T.primary, fontSize: 15, fontWeight: '600' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 29, 57, 0.38)' },
  modal: { maxHeight: '90%', backgroundColor: T.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  modalContent: { gap: 16, padding: 20 },
});
