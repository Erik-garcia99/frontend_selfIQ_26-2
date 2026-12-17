import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

// Controles compartidos: el mismo diseño dentro de Estantes, Mapas y Equipos.
export const controlStyles = StyleSheet.create({
  field: { gap: 8 },
  label: { color: T.text, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  input: {
    minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: T.border,
    backgroundColor: T.surface, paddingHorizontal: 16, paddingVertical: 12,
    color: T.text, fontSize: 16, lineHeight: 24,
  },
  inputFocused: { borderColor: T.primary, backgroundColor: T.background },
  readOnly: { color: T.text, fontSize: 16, lineHeight: 24 },
  fieldCard: { backgroundColor: T.surface, borderRadius: 24, padding: 20, gap: 8 },
  section: { color: T.text, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  notice: { backgroundColor: T.soft, borderRadius: 24, padding: 20, gap: 8 },
  noticeError: { backgroundColor: T.errorSoft, borderWidth: 1, borderColor: T.errorMuted },
  noticeTitle: { color: T.text, fontSize: 17, lineHeight: 23, fontWeight: '600' },
  copy: { color: T.secondary, fontSize: 14, lineHeight: 20 },
  errorText: { color: T.errorInk },
  action: {
    minHeight: 48, borderRadius: 24, paddingHorizontal: 20, paddingVertical: 12,
    backgroundColor: T.primary, alignItems: 'center', justifyContent: 'center',
  },
  actionTall: { minHeight: 56, borderRadius: 28 },
  actionSecondary: { backgroundColor: T.soft },
  actionDanger: { backgroundColor: T.errorSoft },
  actionText: { color: T.onPrimary, fontSize: 15, lineHeight: 22, fontWeight: '600', textAlign: 'center' },
  actionSecondaryText: { color: T.primary },
  row: { minHeight: 64, borderRadius: 20, padding: 16, backgroundColor: T.surface, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBody: { flex: 1, gap: 4 },
  rowLabel: { color: T.text, fontSize: 16, lineHeight: 22, fontWeight: '500' },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.65 },
});
