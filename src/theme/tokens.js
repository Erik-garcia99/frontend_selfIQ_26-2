import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

// Estilos aislados de Claves de registro. Reutiliza la escala azul aprobada;
// los estados añaden solo verde/ámbar/rojo con texto e icono.
export const tokenStyles = StyleSheet.create({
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

  codeBox: { backgroundColor: T.soft, borderRadius: 20, padding: 20, gap: 6, alignItems: 'center' },
  codeLabel: { color: T.secondary, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 },
  codeValue: { color: T.text, fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: 1, textAlign: 'center' },
  codeEmpty: { color: T.secondary, fontSize: 15, lineHeight: 21, textAlign: 'center' },

  notice: { borderRadius: 16, padding: 16, gap: 6, backgroundColor: T.soft },
  noticeError: { backgroundColor: T.errorSoft, borderWidth: 1, borderColor: T.errorMuted },
  noticeWarning: { backgroundColor: T.warningSoft, borderWidth: 1, borderColor: T.warning },
  noticeSuccess: { backgroundColor: '#EAF6EF', borderWidth: 1, borderColor: '#1E8E5A' },
  noticeTitle: { color: T.text, fontSize: 15, fontWeight: '600' },
  noticeErrorTitle: { color: T.errorInk },
  noticeWarningTitle: { color: T.warningInk },
  noticeSuccessTitle: { color: '#166B43' },
  noticeText: { color: T.secondary, fontSize: 14, lineHeight: 20 },
  noticeErrorText: { color: T.errorInk },
  noticeWarningText: { color: T.warningInk },
  noticeSuccessText: { color: '#166B43' },

  action: {
    minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: T.primary, paddingHorizontal: 20,
  },
  actionSecondary: { backgroundColor: T.soft },
  actionText: { color: T.onPrimary, fontSize: 15, fontWeight: '600' },
  actionSecondaryText: { color: T.primary },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.65 },
  actions: { gap: 10 },

  field: { gap: 6 },
  fieldLabel: { color: T.text, fontSize: 14, fontWeight: '600' },
  input: {
    minHeight: 52, borderRadius: 16, backgroundColor: T.background,
    borderWidth: 1, borderColor: T.border, paddingHorizontal: 16, paddingVertical: 12,
    color: T.text, fontSize: 16,
  },
  fieldHint: { color: T.secondary, fontSize: 13, lineHeight: 18 },

  choices: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: T.background, borderWidth: 1, borderColor: T.border, paddingHorizontal: 12,
  },
  choiceSelected: { backgroundColor: T.selected, borderColor: T.selected },
  choiceText: { color: T.secondary, fontSize: 14, fontWeight: '600' },
  choiceTextSelected: { color: T.text, fontWeight: '700' },

  loading: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  loadingText: { color: T.secondary, fontSize: 14 },

  modalLayer: { flex: 1, backgroundColor: 'rgba(0, 29, 57, 0.45)', justifyContent: 'center', padding: 16 },
  // El límite va en el panel, no en el contenido: lo largo se desplaza dentro.
  modal: { maxHeight: '88%', backgroundColor: T.surface, borderRadius: 24, overflow: 'hidden' },
  modalScroll: { padding: 20, gap: 12 },
  modalTitle: { color: T.text, fontSize: 20, lineHeight: 26, fontWeight: '600' },
  tokenValue: {
    color: T.text, backgroundColor: T.background, borderRadius: 16, padding: 16,
    fontSize: 15, lineHeight: 22,
  },
  tokenMeta: { color: T.secondary, fontSize: 13, lineHeight: 18 },
  tokenDetail: { color: T.secondary, fontSize: 14, lineHeight: 20 },
});
