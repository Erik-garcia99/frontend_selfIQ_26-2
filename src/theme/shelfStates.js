import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

// Estilos aislados de Ocupación por cámara. Reutiliza la escala azul aprobada;
// los estados solo añaden ámbar/rojo con símbolo, color y palabra.
export const shelfStateStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: T.background },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 24, gap: 20 },
  header: { gap: 12 },
  back: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  backText: { color: T.primary, fontSize: 15, fontWeight: '500' },
  title: { color: T.text, fontSize: 32, lineHeight: 38, fontWeight: '600', letterSpacing: -1 },
  caption: { color: T.secondary, fontSize: 14, lineHeight: 20 },

  list: { gap: 12 },
  card: { backgroundColor: T.surface, borderRadius: 24, padding: 20, gap: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  cardTitle: { flexShrink: 1, color: T.text, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  detail: { color: T.secondary, fontSize: 14, lineHeight: 20 },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  value: { color: T.text, fontSize: 34, lineHeight: 40, fontWeight: '600', letterSpacing: -1 },
  quality: { flexShrink: 1, textAlign: 'right', color: T.secondary, fontSize: 13, lineHeight: 18 },
  meta: { color: T.secondary, fontSize: 12, lineHeight: 17 },

  chip: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  chipAdequate: { backgroundColor: T.soft },
  chipMedium: { backgroundColor: T.warningSoft },
  chipLow: { backgroundColor: T.errorSoft },
  chipEmpty: { backgroundColor: T.errorSoft },
  chipUnknown: { backgroundColor: T.background, borderWidth: 1, borderColor: T.border },
  chipText: { fontSize: 12, fontWeight: '700' },
  chipTextAdequate: { color: T.primary },
  chipTextMedium: { color: T.warningInk },
  chipTextLow: { color: T.errorInk },
  chipTextEmpty: { color: T.errorInk },
  chipTextUnknown: { color: T.secondary },

  notice: { borderRadius: 24, padding: 20, backgroundColor: T.soft, gap: 8 },
  noticeError: { backgroundColor: T.errorSoft, borderWidth: 1, borderColor: T.errorMuted },
  noticeTitle: { color: T.text, fontSize: 17, lineHeight: 23, fontWeight: '600' },
  noticeErrorTitle: { color: T.errorInk },
  noticeText: { color: T.secondary, fontSize: 14, lineHeight: 20 },
  noticeErrorText: { color: T.errorInk },

  action: {
    minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: T.primary, paddingHorizontal: 20,
  },
  actionSecondary: { backgroundColor: T.soft },
  actionText: { color: T.onPrimary, fontSize: 15, fontWeight: '600' },
  actionSecondaryText: { color: T.primary },

  linkWrap: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: T.primary, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.65 },
});
