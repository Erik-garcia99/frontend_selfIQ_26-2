import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

export const storeStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: T.background },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 24, gap: 24 },
  header: { gap: 12 },
  title: { color: T.text, fontSize: 32, lineHeight: 38, fontWeight: '600', letterSpacing: -1 },
  section: { gap: 12 },
  sectionTitle: { color: T.text, fontSize: 18, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '44%', flexGrow: 1, minWidth: 128, minHeight: 112, backgroundColor: T.surface, borderRadius: 24, padding: 16, gap: 16 },
  tileSoft: { backgroundColor: T.soft },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileText: { color: T.text, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  pressed: { opacity: 0.65 },
});
