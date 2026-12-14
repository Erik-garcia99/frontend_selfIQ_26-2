import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

export const registrationStyles = StyleSheet.create({
  steps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  step: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 24, backgroundColor: T.surface },
  stepActive: { backgroundColor: T.selected },
  stepText: { color: T.secondary, fontSize: 14, fontWeight: '500' },
  stepActiveText: { color: T.primary, fontWeight: '600' },
  introduction: { padding: 24, borderRadius: 28, backgroundColor: T.soft, gap: 12 },
  heading: { color: T.text, fontSize: 22, lineHeight: 28, fontWeight: '600' },
  copy: { color: T.secondary, fontSize: 16, lineHeight: 24 },
  section: { gap: 16 },
  option: { minHeight: 64, padding: 16, borderRadius: 20, gap: 8, backgroundColor: T.surface, borderWidth: 1, borderColor: T.border },
  selected: { backgroundColor: T.soft, borderColor: T.primary },
  optionTitle: { color: T.text, fontSize: 17, lineHeight: 24, fontWeight: '500' },
  connection: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  offline: { backgroundColor: T.warningSoft, borderColor: T.warning },
  offlineText: { color: T.warningInk, fontSize: 14, lineHeight: 20 },
  progress: { padding: 24, borderRadius: 28, backgroundColor: T.soft, gap: 16, alignItems: 'flex-start' },
});
