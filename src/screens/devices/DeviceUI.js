import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { BottomNav, Info, Primary } from '../../components/layout';
import { homeTokens as T } from '../../theme/home';
import { shelvesStyles as S } from '../../theme/shelves';
import { controlStyles as U } from '../../theme/controls';
import { AccountIcon } from '../../components/account';
import { useSafeInsets } from '../../components/safeArea';
import { useDevices } from '../../context/DeviceContext';
import { createAforoPoller } from '../../utils/aforoPolling';
export { FieldCard, Primary, Info, NavRow, SectionLabel } from '../../components/layout';
export { useDevices } from '../../context/DeviceContext';
export { deviceLabel, statusLabel, LIGHT_LIMIT } from '../../services/deviceService';
export function Shell({ go, title, subtitle, back = 'devices', busy = false, children }) {
  const insets = useSafeInsets();
  const backLabel = ({ devices: 'Equipos', 'registered-devices': 'Equipos',
    'aforo-detail': 'Equipo', 'camera-detail': 'Cámara', guide: 'Guía LED' })[back] || 'Volver';
  return <View style={S.page}>
    <KeyboardAvoidingView style={S.scroll} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top}>
      <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
        <View style={S.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Volver a ${backLabel}`}
            accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => go(back)}
            style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
            <AccountIcon name="back" /><Text style={S.backText}>{backLabel}</Text>
          </Pressable>
          <Text accessibilityRole="header" style={S.title}>{title}</Text>
          {subtitle ? <Text style={S.detail}>{subtitle}</Text> : null}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}
export function Copy({ children }) { return <Text style={U.copy}>{children}</Text>; }
export function ErrorNotice({ message }) { return message ? <Info tone="error" title="No pudimos completar la acción">{message}</Info> : null; }
export function Wait({ children }) { return <Info><ActivityIndicator color={T.primary} /><Copy>{children || 'Cargando…'}</Copy></Info>; }
export function useData(operation, payload = {}, { poll = false } = {}) {
  const pollController = useRef(null);
  const { request } = useDevices(); const [version, setVersion] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const key = JSON.stringify(payload);
  // Reset during render (instead of inside the effect) to avoid cascading renders.
  const requestKey = `${operation}:${key}:${version}`;
  const [previousKey, setPreviousKey] = useState(requestKey);
  if (previousKey !== requestKey) {
    setPreviousKey(requestKey);
    setState({ loading: true, data: null, error: '' });
  }
  useEffect(() => {
    if (poll) {
      const poller = createAforoPoller({
        load: () => request(operation, JSON.parse(key)),
        onChange: state => setState({
          data: state.data, loading: state.loading && !state.data, error: state.error,
        }),
      });
      pollController.current = poller;
      let active = true;
      Promise.resolve().then(() => {
        if (active) poller.setActive(AppState.currentState == null || AppState.currentState === 'active');
      });
      const subscription = AppState.addEventListener('change', state => poller.setActive(state === 'active'));
      return () => { active = false; pollController.current = null; subscription.remove(); poller.stop(); };
    }
    let active = true;
    request(operation, JSON.parse(key)).then(data => { if (active) setState({ loading: false, data, error: '' }); })
      .catch(error => { if (active) setState({ loading: false, data: null, error: error.message || 'No se pudo cargar la información.' }); });
    return () => { active = false; };
  }, [operation, key, version, request, poll]);
  return { ...state, reload: () => setVersion(v => v + 1),
    refresh: () => pollController.current?.refresh() };
}
export function LoadState({ state, children }) {
  if (state.loading) return <Wait />;
  if (state.error) return <><ErrorNotice message={state.error} /><Primary onPress={state.reload}>Reintentar</Primary></>;
  return children;
}
export function useSave(go) {
  const d = useDevices(); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function save(operation, payload, destination) {
    if (busy) return; setBusy(true); setError('');
    try { const result = await d.mutate(operation, payload); if (!result?.id) throw new Error('missing confirmation');
       if (operation === 'updateDevice') d.selectDevice(result);
       d.setResult(result); go(destination);
    } catch (failure) {
      setError(failure?.status === 409
        ? 'Esa luz está ocupada por otra guía. Espera a que termine y vuelve a guardar.'
        : 'No pudimos confirmar los cambios. Revisa la información guardada antes de intentarlo de nuevo.');
    }
    finally { setBusy(false); }
  }
  return { busy, error, save };
}
