import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

export const deviceDetailStyles = StyleSheet.create({
  summary: { backgroundColor: T.soft, borderRadius: 24, padding: 20, gap: 12 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap' },
  section: { gap: 12 },
  readings: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  reading: { flexGrow: 1, flexBasis: 140, backgroundColor: T.surface, borderRadius: 24, padding: 20, gap: 12 },
  value: { color: T.text, fontSize: 28, lineHeight: 36, fontWeight: '600' },
  missing: { gap: 8 },
  facts: { padding: 20, gap: 20 },
  fact: { gap: 4 },
  factValue: { color: T.text, fontSize: 16, lineHeight: 24 },
  delete: { minHeight: 48, padding: 16, borderRadius: 24, alignItems: 'center' },
  deleteText: { color: T.errorInk, fontSize: 15, fontWeight: '600' },
});
