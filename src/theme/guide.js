import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

export const guideStyles = StyleSheet.create({
  card: { backgroundColor: T.surface, borderRadius: 24, padding: 20, gap: 12 },
  section: { gap: 12 },
  heading: { color: T.text, fontSize: 20, lineHeight: 28, fontWeight: '600' },
  title: { color: T.text, fontSize: 17, lineHeight: 24, fontWeight: '500' },
  copy: { color: T.secondary, fontSize: 14, lineHeight: 21 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  status: { alignSelf: 'flex-start', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: T.soft, flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusText: { color: T.primary, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  warning: { backgroundColor: T.warningSoft, borderWidth: 1, borderColor: T.warning },
  warningText: { color: T.warningInk },
  channel: { backgroundColor: T.surface, borderRadius: 24, overflow: 'hidden' },
  channelHead: { minHeight: 72, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { flex: 1, gap: 4 },
  channelActions: { padding: 20, paddingTop: 0, gap: 12 },
  choice: { minHeight: 48, borderRadius: 20, padding: 16, justifyContent: 'center', backgroundColor: T.surface, borderWidth: 1, borderColor: T.border },
  choiceSelected: { backgroundColor: T.selected, borderColor: T.selected },
  danger: { minHeight: 48, borderRadius: 24, padding: 16, backgroundColor: T.errorSoft, justifyContent: 'center' },
  dangerText: { color: T.errorInk, fontSize: 15, lineHeight: 22, fontWeight: '600' },
  dangerZone: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
});
