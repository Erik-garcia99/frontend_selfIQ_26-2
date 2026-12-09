import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

// Estilos aislados de Historial de cambios. Reutiliza la escala azul aprobada.
export const logStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: T.background },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 24, gap: 20 },
  header: { gap: 12 },
  back: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  backText: { color: T.primary, fontSize: 15, fontWeight: '500' },
  title: { color: T.text, fontSize: 32, lineHeight: 38, fontWeight: '600', letterSpacing: -1 },
  caption: { color: T.secondary, fontSize: 14, lineHeight: 20 },

  card: { backgroundColor: T.surface, borderRadius: 24, padding: 20, gap: 16 },
  cardTitle: { color: T.text, fontSize: 17, lineHeight: 23, fontWeight: '600' },
  cardHint: { color: T.secondary, fontSize: 14, lineHeight: 20 },

  filterToggle: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 12, borderRadius: 16, paddingHorizontal: 16, backgroundColor: T.soft,
  },
  filterToggleText: { color: T.primary, fontSize: 15, fontWeight: '600' },
  filterCount: {
    color: T.primary, backgroundColor: T.surface, borderRadius: 12,
    paddingHorizontal: 9, paddingVertical: 3, fontSize: 12, fontWeight: '700',
  },

  field: { gap: 6 },
  fieldLabel: { color: T.text, fontSize: 14, fontWeight: '600' },
  fieldHint: { color: T.secondary, fontSize: 13, lineHeight: 18 },
  inputRow: { flexDirection: 'row', gap: 12 },
  inputHalf: { flex: 1 },
  input: {
    minHeight: 52, borderRadius: 16, backgroundColor: T.background,
    borderWidth: 1, borderColor: T.border, paddingHorizontal: 16, paddingVertical: 12,
    color: T.text, fontSize: 16,
  },

  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    minHeight: 44, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 22,
    backgroundColor: T.background, borderWidth: 1, borderColor: T.border,
    alignItems: 'center', justifyContent: 'center',
  },
  choiceOn: { backgroundColor: T.selected, borderColor: T.selected },
  choiceText: { color: T.secondary, fontSize: 14, fontWeight: '600' },
  choiceTextOn: { color: T.text, fontWeight: '700' },

  actions: { gap: 10 },
  action: {
    minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: T.primary, paddingHorizontal: 20,
  },
  actionSecondary: { backgroundColor: T.soft },
  actionText: { color: T.onPrimary, fontSize: 15, fontWeight: '600' },
  actionSecondaryText: { color: T.primary },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.65 },

  notice: { borderRadius: 16, padding: 16, gap: 6, backgroundColor: T.soft },
  noticeError: { backgroundColor: T.errorSoft, borderWidth: 1, borderColor: T.errorMuted },
  noticeTitle: { color: T.text, fontSize: 15, fontWeight: '600' },
  noticeErrorTitle: { color: T.errorInk },
  noticeText: { color: T.secondary, fontSize: 14, lineHeight: 20 },
  noticeErrorText: { color: T.errorInk },

  loading: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  loadingText: { color: T.secondary, fontSize: 14 },

  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pagerLabel: { color: T.secondary, fontSize: 13, flex: 1, textAlign: 'center' },
  pagerButton: {
    minHeight: 44, minWidth: 96, paddingHorizontal: 14, borderRadius: 22,
    backgroundColor: T.soft, alignItems: 'center', justifyContent: 'center',
  },
  pagerButtonText: { color: T.primary, fontSize: 14, fontWeight: '600' },

  list: { backgroundColor: T.surface, borderRadius: 20, overflow: 'hidden' },
  entry: { padding: 16, gap: 6 },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.border },
  entryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  entryDate: { color: T.secondary, fontSize: 12, lineHeight: 16, flexShrink: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    color: T.primary, backgroundColor: T.soft, borderRadius: 12,
    paddingHorizontal: 9, paddingVertical: 4, fontSize: 11, fontWeight: '700',
  },
  chipWarning: { color: T.warningInk, backgroundColor: T.warningSoft },
  chipCritical: { color: T.errorInk, backgroundColor: T.errorSoft },
  entryTitle: { color: T.text, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  entryDetail: { color: T.secondary, fontSize: 13, lineHeight: 19 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: T.primary, fontSize: 14, fontWeight: '600' },

  empty: { gap: 10, paddingVertical: 8 },
  emptyTitle: { color: T.text, fontSize: 16, fontWeight: '600' },
  emptyText: { color: T.secondary, fontSize: 14, lineHeight: 20 },

  modalLayer: { flex: 1, backgroundColor: 'rgba(0, 29, 57, 0.45)', justifyContent: 'center', padding: 16 },
  modal: { maxHeight: '88%', backgroundColor: T.surface, borderRadius: 24, overflow: 'hidden' },
  modalBody: { padding: 20, gap: 12 },
  modalTitle: { color: T.text, fontSize: 20, lineHeight: 26, fontWeight: '600' },
  csv: { maxHeight: 360, backgroundColor: T.background, borderRadius: 16, padding: 12 },
  csvText: { color: T.text, fontSize: 12, lineHeight: 18 },
});
