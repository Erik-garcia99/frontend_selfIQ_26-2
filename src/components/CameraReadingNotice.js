import { StyleSheet, Text, View } from 'react-native';
import CloudOffIcon from './CloudOffIcon';
import { homeTokens as T } from '../theme/home';

export function cameraReadingNotice({ online, outdated = false, hasReading = false, photo = false }) {
  if (online !== false && !outdated) return null;
  const title = online === false ? 'Sin conexión con la cámara' : 'Sin actualizar';
  const detail = hasReading
    ? photo ? 'Se muestra la última foto registrada, no una captura nueva.'
      : 'Se muestra la última lectura registrada, no una medición actual.'
    : photo ? 'No hay una foto disponible.' : 'No hay una lectura disponible.';
  return { title, detail };
}

export default function CameraReadingNotice(props) {
  const notice = cameraReadingNotice(props);
  if (!notice) return null;
  return <View style={S.row} accessibilityLiveRegion="polite">
    <CloudOffIcon />
    <View style={S.text}>
      <Text style={S.title}>{notice.title}</Text>
      <Text style={S.detail}>{notice.detail}</Text>
    </View>
  </View>;
}

const S = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  text: { flex: 1, gap: 4 },
  title: { color: T.primary, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  detail: { color: T.secondary, fontSize: 14, lineHeight: 20 },
});
