import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors as C } from '../theme/colors';
import { styles } from '../theme/styles';
import { temperaturePresentation } from '../utils/temperature';
import { homeStyles as H, homeTokens as T } from '../theme/home';
import { Primary } from './layout';
import { useSafeInsets } from './safeArea';
import ArrowUpRight from './ArrowUpRight';
import NoReading from './NoReading';
import { homeReading } from '../utils/homeReading';

const backgrounds = { cold: C.blue, comfortable: C.greenSoft, hot: '#FFC7C4', unavailable: C.border };

// Reutiliza el recuadro original dentro de Aforo actual; no agrega tarjetas a Inicio.
export default function TemperatureIndicator({ telemetry, appearance }) {
  const home = appearance === 'home';
  const [expanded, setExpanded] = useState(false);
  const insets = useSafeInsets();
  const { branches, branchId, selectBranch, data, loading, refresh } = telemetry;
  const reading = temperaturePresentation(telemetry);
  const current = home ? homeReading(telemetry, 'temperature_c') : null;
  const hideValue = home && !current.available;
  const status = hideValue ? current.status : reading.status;
  const branch = branches.find((item) => item.id === branchId);
  const backgroundColor = backgrounds[hideValue ? 'unavailable' : reading.tone];
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Temperatura: ${hideValue ? status : `${reading.label}. ${status}`}. Ver detalles.`}
      accessibilityHint={home ? 'Consulta la última medición o vuelve a intentar la consulta.' : 'Consulta la última medición, cambia de sucursal o vuelve a intentar la consulta.'}
      onPress={() => setExpanded(true)} style={[styles.temp, { backgroundColor }, home && H.temperature]}>
      {home ? <View style={H.temperatureHeader}><Text style={H.temperatureTitle}>Temperatura</Text><ArrowUpRight /></View>
        : <Text style={styles.tempTitle}>Temperatura</Text>}
      {hideValue ? <NoReading /> : <Text accessibilityLiveRegion="polite" style={home ? H.temperatureValue : styles.tempValue}>{reading.label}</Text>}
      {home ? <Text style={H.temperatureStatus}>{status}</Text>
        : reading.tone === 'unavailable' && <Text style={s.status}>{reading.status}</Text>}
    </Pressable>
    <Modal transparent visible={expanded} animationType="fade" onRequestClose={() => setExpanded(false)}>
      <View style={s.overlay}><View accessibilityViewIsModal style={s.sheet}>
        <ScrollView contentContainerStyle={[s.details, { paddingBottom: 24 + insets.bottom }]}>
          <Text accessibilityRole="header" style={s.title}>Temperatura</Text>
          {branch && <Text style={s.copy}>{branch.name}</Text>}
          {hideValue ? <><NoReading /><Text style={s.copy}>{status}</Text></>
            : <Text style={s.value}>{reading.label} · {reading.status}</Text>}
          <Text accessibilityLiveRegion="polite" style={s.copy}>{hideValue ? 'Intenta actualizar la temperatura.' : reading.detail}</Text>
          {!home && telemetry.error ? <Text style={s.copy}>Motivo: {telemetry.error}{telemetry.errorStatus ? ` (HTTP ${telemetry.errorStatus})` : ''}</Text> : null}
          {data?.measured_at && <Text style={s.copy}>Última medición: {new Date(data.measured_at).toLocaleString('es-MX')}</Text>}
          {!home && branches.length > 1 && <View style={s.branches}>
            <Text style={s.copy}>Consultar sucursal</Text>
            {branches.map((item) => <Pressable key={item.id} accessibilityRole="button"
              accessibilityState={{ selected: item.id === branchId }}
              onPress={() => { selectBranch(item.id); setExpanded(false); }}
              style={[s.branch, item.id === branchId && s.selected]}>
              <Text style={s.copy}>{item.name}</Text>
            </Pressable>)}
          </View>}
          <Primary accessibilityLabel="Actualizar temperatura" onPress={refresh} loading={loading}
            loadingLabel="Actualizando…">Actualizar</Primary>
          <Primary variant="light" onPress={() => setExpanded(false)}>Cerrar</Primary>
        </ScrollView>
      </View></View>
    </Modal>
  </>;
}

const s = StyleSheet.create({
  status: { color: C.navy, fontSize: 10, lineHeight: 12, marginTop: 2 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 29, 57, 0.38)' },
  sheet: { maxHeight: '90%', backgroundColor: T.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  details: { gap: 16, padding: 20 },
  title: { color: T.text, fontSize: 22, lineHeight: 28, fontWeight: '600' },
  value: { color: T.text, fontSize: 28, lineHeight: 34, fontWeight: '600' },
  copy: { color: T.secondary, fontSize: 14, lineHeight: 20 },
  branches: { gap: 8, marginTop: 8 },
  branch: { minHeight: 48, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: T.border, justifyContent: 'center' },
  selected: { backgroundColor: T.selected },
});
