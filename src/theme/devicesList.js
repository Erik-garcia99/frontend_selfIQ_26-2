import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

// Equipos: mismos tokens que Inicio, Estantes y Productos. Los controles
// comunes salen de shelves.js para que se vean idénticos en cada pantalla.
export const devicesListStyles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 48, borderRadius: 24, paddingHorizontal: 16,
    justifyContent: 'center', backgroundColor: T.surface,
    borderWidth: 1, borderColor: T.border,
  },
  chipSelected: { backgroundColor: T.selected, borderColor: T.selected },
  chipText: { color: T.secondary, fontSize: 14, fontWeight: '500' },
  chipTextSelected: { color: T.primary, fontWeight: '600' },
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
  badge: {
    borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5,
    backgroundColor: T.soft, flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  badgeText: { color: T.primary, fontSize: 12, fontWeight: '600' },
  badgeOffline: { backgroundColor: T.warningSoft, borderWidth: 1, borderColor: T.warning },
  badgeOfflineText: { color: T.warningInk },
  badgeUnknown: { backgroundColor: T.background },
  badgeUnknownText: { color: T.secondary },
  pager: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pagerButton: {
    minHeight: 48, borderRadius: 24, paddingHorizontal: 16,
    justifyContent: 'center', backgroundColor: T.surface,
    borderWidth: 1, borderColor: T.border,
  },
  pagerText: { color: T.secondary, fontSize: 14, flexShrink: 0 },
  field: { gap: 8 },
  fieldLabel: { color: T.text, fontSize: 14, fontWeight: '500' },
  input: {
    minHeight: 52, borderRadius: 16, backgroundColor: T.surface,
    borderWidth: 1, borderColor: T.border, paddingHorizontal: 16,
    color: T.text, fontSize: 16,
  },
});
