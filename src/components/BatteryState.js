import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors as C } from '../theme/colors';
import { batteryState } from '../utils/battery';

const TONES = { ok: C.green, warning: '#B26A00', critical: C.danger, unavailable: C.mutedSoft };

// F-29: estado lleno / medio / vacío del nodo de aforo y su alerta <20 %.
// `data` es la respuesta del backend; `onPress` opcional vuelve a consultar.
export default function BatteryState({ data, loading = false, error = '', onPress, compact = false }) {
  const state = batteryState(data?.battery_pct);
  const stale = data?.status === 'stale';
  const tone = stale ? TONES.unavailable : TONES[state.tone];
  const summary = loading && !data ? 'Consultando…'
    : state.percent == null ? 'Sin dato'
      : `${state.label} · ${Math.round(state.percent)} %`;
  const detail = data?.voltage_mv == null ? '' : `${Math.round(data.voltage_mv)} mV`;
  return <Pressable accessibilityRole={onPress ? 'button' : 'text'}
    accessibilityLabel={`Batería: ${summary}${state.alert ? '. Batería baja.' : ''}`}
    accessibilityHint={onPress ? 'Vuelve a consultar la batería.' : undefined}
    disabled={!onPress} onPress={onPress} style={[s.card, compact && s.compact]}>
    <View style={s.row}>
      <View style={[s.shell, { borderColor: tone }]} accessible={false}>
        <View style={[s.fill, { backgroundColor: tone, width: `${state.percent ?? 0}%` }]} />
      </View>
      <View style={s.texts}>
        <Text style={s.label}>Batería</Text>
        <Text accessibilityLiveRegion="polite" style={[s.value, { color: tone }]}>
          {summary}{detail ? ` · ${detail}` : ''}
        </Text>
      </View>
      {loading ? <ActivityIndicator size="small" color={tone} /> : null}
    </View>
    {state.alert ? <Text style={[s.note, { color: TONES.critical }]}>
      Batería baja: conecta el cargador del nodo.
    </Text> : null}
    {stale ? <Text style={s.note}>La lectura está desactualizada; se reintentará.</Text> : null}
    {error ? <Text style={[s.note, { color: TONES.critical }]}>{error}</Text> : null}
  </Pressable>;
}

const s = StyleSheet.create({
  card: { backgroundColor: C.white, borderRadius: 16, padding: 14, marginBottom: 12, gap: 6 },
  compact: { paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  shell: { width: 38, height: 18, borderWidth: 2, borderRadius: 5, padding: 2, justifyContent: 'center' },
  fill: { height: '100%', borderRadius: 2 },
  texts: { flex: 1 },
  label: { color: C.muted, fontSize: 11, fontWeight: '500', marginBottom: 2 },
  value: { fontSize: 14, fontWeight: '700' },
  note: { color: C.muted, fontSize: 12, lineHeight: 16 },
});
