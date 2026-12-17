import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

export const thresholdStyles = StyleSheet.create({
  card: { backgroundColor: T.surface, borderRadius: 24, padding: 20, gap: 20 },
  heading: { gap: 6 },
  field: { gap: 8 },
  label: { color: T.text, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', borderRadius: 16,
    borderWidth: 1, borderColor: T.border, backgroundColor: T.background,
  },
  inputFocused: { borderColor: T.primary },
  input: { flex: 1, minHeight: 52, paddingHorizontal: 16, paddingVertical: 12, color: T.text, fontSize: 16 },
  unit: { color: T.secondary, fontSize: 16, paddingRight: 16 },
});
