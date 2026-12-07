import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

// Catálogo: usa la misma escala que Inicio y Estantes. Los controles que se
// repiten (botones, avisos, panel) salen de shelves.js para que se vean igual.
export const productsStyles = StyleSheet.create({
  search: {
    minHeight: 52, borderRadius: 26, backgroundColor: T.surface,
    borderWidth: 1, borderColor: T.border, paddingHorizontal: 20,
    color: T.text, fontSize: 16,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 48, borderRadius: 24, paddingHorizontal: 16,
    justifyContent: 'center', backgroundColor: T.surface,
    borderWidth: 1, borderColor: T.border,
  },
  chipSelected: { backgroundColor: T.selected, borderColor: T.selected },
  chipText: { color: T.secondary, fontSize: 14, fontWeight: '500' },
  chipTextSelected: { color: T.primary, fontWeight: '600' },
  more: {
    minHeight: 48, borderRadius: 24, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: T.soft,
  },
  moreText: { color: T.primary, fontSize: 14, fontWeight: '600' },
  choice: {
    minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: T.border,
  },
  pager: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pagerButton: {
    minHeight: 48, borderRadius: 24, paddingHorizontal: 16,
    justifyContent: 'center', backgroundColor: T.surface,
    borderWidth: 1, borderColor: T.border,
  },
  pagerText: { color: T.secondary, fontSize: 14, flexShrink: 0 },
  section: { gap: 12 },
  sectionHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 },
  sectionTitle: { color: T.text, fontSize: 18, fontWeight: '600' },
  sectionCount: { color: T.secondary, fontSize: 14 },
  group: { backgroundColor: T.surface, borderRadius: 24, overflow: 'hidden' },
  pad: { padding: 16 },
  row: {
    minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingVertical: 12,
  },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.border },
  rowBody: { flex: 1, gap: 4 },
  name: { color: T.text, fontSize: 17, lineHeight: 23, fontWeight: '500' },
  detail: { color: T.secondary, fontSize: 13, lineHeight: 19 },
  locationLink: { minHeight: 48, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12 },
  locationText: { color: T.primary, fontSize: 14, fontWeight: '600' },
  badge: {
    borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5,
    backgroundColor: T.soft,
  },
  badgeText: { color: T.primary, fontSize: 12, fontWeight: '600' },
  badgeInactive: { backgroundColor: T.background },
  badgeInactiveText: { color: T.secondary },
  link: {
    minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, borderRadius: 20, backgroundColor: T.surface,
  },
  linkText: { flex: 1, color: T.text, fontSize: 16, fontWeight: '500' },
  field: { gap: 8 },
  fieldLabel: { color: T.text, fontSize: 14, fontWeight: '500' },
  fieldError: { color: T.errorInk, fontSize: 14, lineHeight: 20 },
  input: {
    minHeight: 52, borderRadius: 16, backgroundColor: T.surface,
    borderWidth: 1, borderColor: T.border, paddingHorizontal: 16,
    color: T.text, fontSize: 16,
  },
});
