import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import CloudOffIcon from '../../components/CloudOffIcon';
import { useSafeInsets } from '../../components/safeArea';
import { homeTokens as T } from '../../theme/home';
import { shelvesStyles as S } from '../../theme/shelves';
import { guideStyles as G } from '../../theme/guide';
import { DeviceField, DevicesAction, DevicesNotice } from './DevicesUI';
import { useDevices } from './DeviceUI';
import { guideControlError } from './guideControl';

export function Shell({ go, title, subtitle, back = 'guide', busy = false, children }) {
  const insets = useSafeInsets();
  const backLabel = { guide: 'Guía LED', 'registered-devices': 'Equipos', panel: 'Tienda', 'add-light': 'Configurar luz', 'edit-light': 'Editar luz' }[back] || 'Volver';
  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Volver a ${backLabel}`} disabled={busy}
          onPress={() => go(back)} style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
          <AccountIcon name="back" /><Text style={S.backText}>{backLabel}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={S.title}>{title}</Text>
        {subtitle ? <Text style={G.copy}>{subtitle}</Text> : null}
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function Primary({ variant, ...props }) {
  if (variant !== 'danger') return <DevicesAction {...props} secondary={variant === 'light'} />;
  const off = !!(props.disabled || props.loading);
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy: !!props.loading }} disabled={off}
    onPress={props.onPress} style={({ pressed }) => [G.danger, off && S.disabled, pressed && S.pressed]}>
    <Text style={G.dangerText}>{props.loading ? props.loadingLabel || 'Procesando…' : props.children}</Text>
  </Pressable>;
}
export const FieldCard = DeviceField;
export function Copy({ children }) { return <Text style={G.copy}>{children}</Text>; }
export function SectionLabel({ children }) { return <Text accessibilityRole="header" style={G.heading}>{children}</Text>; }
export function Info({ title, children }) {
  return <View style={G.card}>
    {title ? <Text accessibilityRole="header" style={G.title}>{title}</Text> : null}
    {typeof children === 'string' ? <Copy>{children}</Copy> : children}
  </View>;
}
export function ErrorNotice({ message }) { return message ? <DevicesNotice tone="error" title={message} /> : null; }
export function LoadState({ state, children }) {
  if (state.loading) return <View style={G.row} accessibilityLiveRegion="polite"><ActivityIndicator color={T.primary} /><Copy>Cargando…</Copy></View>;
  if (state.error) return <><ErrorNotice message="No pudimos cargar la información." /><Primary variant="light" onPress={state.reload}>Reintentar</Primary></>;
  return children;
}
export function Choice({ selected, children, ...props }) {
  return <Pressable {...props} accessibilityRole="button" accessibilityState={{ selected: !!selected, disabled: !!props.disabled }}
    style={({ pressed }) => [G.choice, selected && G.choiceSelected, props.disabled && S.disabled, pressed && S.pressed]}>
    <Text style={G.title}>{children}</Text>
  </Pressable>;
}
export function Status({ label, warning = false, offline = false }) {
  return <View style={[G.status, (warning || offline) && G.warning]} accessibilityLiveRegion="polite">
    {offline ? <CloudOffIcon color={T.warningInk} size={18} /> : null}
    <Text style={[G.statusText, (warning || offline) && G.warningText]}>{label}</Text>
  </View>;
}

export function GuideMetadata({ device, onBusy = () => {}, onDirty = () => {} }) {
  const d = useDevices();
  const [base, setBase] = useState(device);
  const [name, setName] = useState(device?.name || '');
  const [location, setLocation] = useState(device?.location || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const lock = useRef(false);
  const dirty = name.trim() !== (base?.name || '').trim() || location.trim() !== (base?.location || '').trim();
  async function save() {
    if (lock.current || !device?.id || !dirty || !name.trim() || !location.trim()) return;
    lock.current = true; setBusy(true); onBusy(true); setError(''); setSaved(false);
    try {
      const result = await d.mutate('updateDevice', { deviceId: device.id, name: name.trim(), location: location.trim() });
      if (result?.id !== device.id || !result.name?.trim() || !result.location?.trim()) throw new Error('not_confirmed');
      const next = { ...device, ...result };
      setBase(next); setName(next.name); setLocation(next.location);
      d.selectDevice(next); d.setResult(next); setSaved(true); onDirty(false);
    } catch { setError('No pudimos confirmar los cambios. Intenta de nuevo.'); }
    finally { lock.current = false; setBusy(false); onBusy(false); }
  }
  return <Info title="Datos del equipo">
    <FieldCard label="Nombre" value={name} editable={!busy} onChangeText={value => { setName(value); setSaved(false); onDirty(value.trim() !== (base?.name || '').trim() || location.trim() !== (base?.location || '').trim()); }} />
    <FieldCard label="Ubicación" value={location} editable={!busy} onChangeText={value => { setLocation(value); setSaved(false); onDirty(name.trim() !== (base?.name || '').trim() || value.trim() !== (base?.location || '').trim()); }} />
    <ErrorNotice message={error} />
    {saved ? <Copy>Cambios guardados</Copy> : null}
    <Primary disabled={!dirty || !name.trim() || !location.trim()} loading={busy} loadingLabel="Guardando…" onPress={save}>Guardar cambios</Primary>
  </Info>;
}

export function LightTest({ channel, onBusy = () => {}, disabled = false }) {
  const d = useDevices();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function test() {
    if (lock.current || disabled || channel == null) return;
    lock.current = true; setBusy(true); onBusy(true); setMessage(''); setError('');
    try {
      const response = await d.mutate('testLight', { deviceId: d.device?.id, channel, durationSeconds: 5 });
      if (response?.status === 'applied' && response.light === 'on') setMessage('Luz activada. Comprueba su ubicación.');
      else if (response?.status === 'rejected') setError('La luz está ocupada. Espera a que termine la otra guía.');
      else setError('No se confirmó el encendido. Estado desconocido.');
    } catch (failure) { setError(guideControlError(failure)); }
    finally { lock.current = false; setBusy(false); onBusy(false); }
  }
  return <View style={G.section}>
    <Primary variant="light" disabled={disabled || channel == null} loading={busy} loadingLabel="Probando…" onPress={test}>Probar luz · 5 s</Primary>
    {message ? <Copy>{message}</Copy> : null}
    <ErrorNotice message={error} />
  </View>;
}

export function confirmDiscard(dirty, proceed) {
  if (!dirty) { proceed(); return; }
  Alert.alert('¿Salir sin guardar?', 'Se perderán los cambios que no guardaste.', [
    { text: 'Seguir editando', style: 'cancel' },
    { text: 'Salir sin guardar', style: 'destructive', onPress: proceed },
  ]);
}
