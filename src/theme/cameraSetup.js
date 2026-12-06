import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

export const cameraSetupStyles = StyleSheet.create({
  center: { alignItems: 'center', gap: 12, padding: 20 },
  muted: { color: T.secondary, fontSize: 14, lineHeight: 21 },
  zoneList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  zoneRow: { minHeight: 48, justifyContent: 'center', backgroundColor: T.surface, borderRadius: 24, paddingVertical: 12, paddingHorizontal: 16 },
  zoneRowActive: { backgroundColor: T.selected },
  zoneName: { color: T.text, fontSize: 16, lineHeight: 24, fontWeight: '500' },
  panel: { backgroundColor: T.surface, borderRadius: 24, padding: 20, gap: 16 },
  panelTitle: { color: T.text, fontSize: 20, lineHeight: 28, fontWeight: '600' },
  imgRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  imgBox: { flexBasis: 140, flexGrow: 1, gap: 8 },
  img: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16, backgroundColor: T.soft, resizeMode: 'contain' },
});
