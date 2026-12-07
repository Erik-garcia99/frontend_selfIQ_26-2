import { StyleSheet } from 'react-native';
import { customerHomeTokens } from './customerHome';

export const customerSearchTokens = {
  ...customerHomeTokens,
  availableInk: '#146C43',
  availableSoft: '#EAF6EF',
  overlay: 'rgba(0, 29, 57, 0.35)',
};
const C = customerSearchTokens;

export const customerSearchStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.background },
  scroll: { flex: 1 },
  content: { padding: 24, gap: 16, paddingBottom: 24 },
  title: { color: C.text, fontSize: 30, fontWeight: '700' },
  back: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  backText: { color: C.primary, fontSize: 14, fontWeight: '600' },
  body: { flex: 1, gap: 4 },
  name: { color: C.text, fontSize: 17, fontWeight: '600', lineHeight: 24 },
  detail: { color: C.secondary, fontSize: 14, lineHeight: 20 },
  search: { backgroundColor: C.surface, borderRadius: 28, borderWidth: 1, borderColor: C.border, paddingLeft: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minHeight: 56, paddingVertical: 16, color: C.text, fontSize: 16 },
  iconButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  section: { color: C.text, fontSize: 18, fontWeight: '600' },
  group: { backgroundColor: C.surface, borderRadius: 24, paddingHorizontal: 16 },
  row: { paddingVertical: 20, gap: 12 },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 8 },
  productBody: { flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: 4 },
  price: { color: C.text, fontSize: 18, fontWeight: '600', lineHeight: 26 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, gap: 8, maxWidth: '100%' },
  badgeText: { flexShrink: 1, fontSize: 14, fontWeight: '500', lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  action: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: C.primary, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 8 },
  actionText: { color: C.onPrimary, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  secondary: { backgroundColor: C.soft },
  secondaryText: { color: C.primary },
  link: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 8 },
  linkText: { color: C.primary, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  notice: { padding: 20, borderRadius: 24, backgroundColor: C.surface, gap: 12 },
  error: { backgroundColor: C.errorSoft },
  errorText: { color: C.errorInk, fontSize: 14, lineHeight: 20 },
  busy: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12 },
  destination: { borderRadius: 20, padding: 16, backgroundColor: C.soft, gap: 8 },
  pressed: { opacity: 0.65 },
  disabled: { opacity: 0.5 },
});
