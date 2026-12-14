import { StyleSheet } from 'react-native';
import { accountTokens as T } from './account';

// Solo Notificaciones y Seguridad: no cambia otras pantallas de Cuenta.
export const accountOptionsStyles = StyleSheet.create({
  notice: { backgroundColor: T.soft, borderRadius: 20, padding: 16, gap: 8 },
  noticeError: { backgroundColor: T.errorSoft, borderWidth: 1, borderColor: T.errorMuted },
  message: { color: T.primary, fontSize: 16, lineHeight: 24, fontWeight: '500' },
  errorMessage: { color: T.errorInk },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toggle: { minHeight: 72, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 16 },
  toggleLabel: { flex: 1, color: T.text, fontSize: 16, lineHeight: 24 },
  secondary: { backgroundColor: T.soft },
  secondaryText: { color: T.primary },
  disclosure: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingVertical: 12 },
  disclosureText: { flex: 1, color: T.primary, fontSize: 16, lineHeight: 24 },
});
