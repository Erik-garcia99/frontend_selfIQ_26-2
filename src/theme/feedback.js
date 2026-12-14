import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

// Tokens del diálogo de resultado, alineados con el resto de la app.
export const feedbackTokens = {
  ...T,
  ok: '#1E8E5A',
  okSoft: '#EAF6EF',
  okInk: '#166B43',
  warning: T.warning,
  warningSoft: T.warningSoft,
  warningInk: T.warningInk,
};

export const feedbackStyles = StyleSheet.create({
  layer: {
    flex: 1, backgroundColor: 'rgba(0, 29, 57, 0.45)',
    alignItems: 'center', justifyContent: 'center', padding: 16,
  },
  panel: {
    width: '100%', maxWidth: 400, backgroundColor: T.surface,
    borderRadius: 24, padding: 24, gap: 12,
  },
  iconWrap: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  iconSuccess: { backgroundColor: feedbackTokens.okSoft },
  iconError: { backgroundColor: T.errorSoft },
  iconWarning: { backgroundColor: T.warningSoft },
  iconInfo: { backgroundColor: T.soft },
  title: { color: T.text, fontSize: 22, lineHeight: 28, fontWeight: '600' },
  message: { color: T.secondary, fontSize: 15, lineHeight: 22 },
  hint: {
    color: T.text, fontSize: 14, lineHeight: 20,
    backgroundColor: T.background, borderRadius: 12, padding: 12,
  },
  code: { color: T.secondary, fontSize: 12, lineHeight: 17 },
  action: {
    minHeight: 48, borderRadius: 24, backgroundColor: T.primary,
    alignItems: 'center', justifyContent: 'center', marginTop: 4,
  },
  actionText: { color: T.onPrimary, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
});
