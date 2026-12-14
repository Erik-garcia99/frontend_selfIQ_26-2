import { Pressable, ScrollView, Text, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import BranchSwitcher from '../../components/BranchSwitcher';
import { useSafeInsets } from '../../components/safeArea';
import { shelfStateStyles as S } from '../../theme/shelfStates';

// Estado visible con símbolo, color y palabra: nunca solo color.
const TONES = {
  adequate: { label: 'Adecuado', symbol: '✓', box: S.chipAdequate, text: S.chipTextAdequate },
  medium: { label: 'Medio', symbol: '•', box: S.chipMedium, text: S.chipTextMedium },
  low: { label: 'Bajo', symbol: '!', box: S.chipLow, text: S.chipTextLow },
  empty: { label: 'Agotado', symbol: '×', box: S.chipEmpty, text: S.chipTextEmpty },
  unknown: { label: 'Desconocido', symbol: '?', box: S.chipUnknown, text: S.chipTextUnknown },
};

const QUALITY = {
  ok: 'Lectura reciente',
  stale: 'Último valor conocido; no es una medición nueva',
  no_data: 'Sin lectura disponible',
  camera_moved: 'La cámara se movió; recalibra la zona',
  not_calibrated: 'Zona sin calibrar',
};

export function ShelfStatesPage({ go, busy = false, children }) {
  const insets = useSafeInsets();
  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver a Tienda" disabled={busy}
          onPress={() => go('panel')} style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
          <AccountIcon name="back" /><Text style={S.backText}>Tienda</Text>
        </Pressable>
        <Text accessibilityRole="header" style={S.title}>Ocupación por cámara</Text>
        <Text style={S.caption}>Espacio ocupado en las zonas observadas por tus cámaras. No es inventario ni conteo de productos.</Text>
        <BranchSwitcher appearance="home" />
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function ShelfStatesNotice({ title, tone = 'soft', children }) {
  const error = tone === 'error';
  return <View style={[S.notice, error && S.noticeError]} accessibilityLiveRegion="polite">
    {title ? <Text style={[S.noticeTitle, error && S.noticeErrorTitle]}>{title}</Text> : null}
    {children ? <Text style={[S.noticeText, error && S.noticeErrorText]}>{children}</Text> : null}
  </View>;
}

export function ShelfStatesAction({ children, onPress, secondary = false, loading = false,
  disabled = false, loadingLabel = 'Procesando…' }) {
  const off = disabled || loading;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy: loading }}
    disabled={off} onPress={onPress}
    style={({ pressed }) => [S.action, secondary && S.actionSecondary, off && S.disabled, pressed && S.pressed]}>
    <Text style={[S.actionText, secondary && S.actionSecondaryText]}>{loading ? loadingLabel : children}</Text>
  </Pressable>;
}

export function ShelfStateCard({ state, canEdit, onEdit }) {
  const tone = TONES[state.status] || TONES.unknown;
  const detail = state.sku ? `${state.sku} · ${state.shelf_name || 'Estante'}` : (state.shelf_name || 'Estante');
  const age = state.quality === 'ok' || state.quality === 'stale'
    ? `Hace ${state.age_seconds ?? '—'} s` : '';
  return <View style={S.card}>
    <View style={S.cardHead}>
      <Text style={S.cardTitle}>{state.roi_name || 'Zona'}</Text>
      <View style={[S.chip, tone.box]}>
        <Text style={[S.chipText, tone.text]}>{`${tone.symbol} ${tone.label}`}</Text>
      </View>
    </View>
    <Text style={S.detail}>{detail}</Text>
    <View style={S.valueRow}>
      <Text accessibilityLabel={`Ocupación visual: ${state.occupancy_pct ?? 'sin lectura'} por ciento`}
        style={S.value}>{state.occupancy_pct === null || state.occupancy_pct === undefined ? '—' : `${state.occupancy_pct}%`}</Text>
      <Text style={S.quality}>{QUALITY[state.quality] || 'Estado no disponible'}</Text>
    </View>
    {age ? <Text style={S.meta}>{age} · Confirmación: {tone.label}</Text> : null}
    {canEdit ? <Pressable accessibilityRole="button" accessibilityLabel={`Ajustar umbrales de ${state.roi_name || 'zona'}`}
      onPress={onEdit} style={S.linkWrap}><Text style={S.linkText}>Ajustar umbrales</Text></Pressable> : null}
  </View>;
}
