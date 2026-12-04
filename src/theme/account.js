import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';
import { colors } from './colors';

// R2: piezas compartidas por Cuenta y Datos personales, sin cambiar otras vistas.
export const accountTokens = {
  ...T,
  danger: colors.danger,
  dangerSoft: '#FCEDEA',
};
const A = accountTokens;

export const accountStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: A.background },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 24, gap: 24 },
  header: { gap: 12 },
  title: { color: A.text, fontSize: 32, lineHeight: 38, fontWeight: '600', letterSpacing: -1 },
  back: { minHeight: 48, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 16 },
  backText: { color: A.primary, fontSize: 16, fontWeight: '500' },
  identity: { backgroundColor: A.soft, borderRadius: 28, padding: 24, gap: 16 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: A.selected, alignItems: 'center', justifyContent: 'center' },
  initials: { color: A.primary, fontSize: 18, fontWeight: '600' },
  name: { color: A.text, fontSize: 24, lineHeight: 30, fontWeight: '600' },
  email: { color: A.primary, fontSize: 14, lineHeight: 20 },
  role: { color: A.primary, fontSize: 13, lineHeight: 18, fontWeight: '500' },
  section: { gap: 12 },
  sectionTitle: { color: A.text, fontSize: 18, fontWeight: '600' },
  group: { backgroundColor: A.surface, borderRadius: 24, paddingHorizontal: 16 },
  row: { minHeight: 72, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: A.border },
  iconWrap: { width: 40, height: 40, borderRadius: 20, backgroundColor: A.soft, justifyContent: 'center', alignItems: 'center' },
  rowBody: { flex: 1, gap: 4 },
  rowLabel: { color: A.text, fontSize: 16, lineHeight: 22, fontWeight: '500' },
  detail: { color: A.secondary, fontSize: 14, lineHeight: 20 },
  dangerText: { color: A.danger },
  logout: { minHeight: 56, borderRadius: 28, padding: 16, backgroundColor: A.dangerSoft, flexDirection: 'row', alignItems: 'center', gap: 12 },
  version: { color: A.secondary, fontSize: 12, textAlign: 'center' },
  formGroup: { backgroundColor: A.surface, borderRadius: 24, padding: 16, gap: 20 },
  field: { gap: 8 },
  fieldLabel: { color: A.text, fontSize: 14, fontWeight: '500' },
  input: { minHeight: 56, borderWidth: 1, borderColor: A.border, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, lineHeight: 24, color: A.text, backgroundColor: A.surface },
  inputFocused: { borderColor: A.primary, backgroundColor: A.background },
  inputError: { borderColor: A.danger },
  fieldError: { color: A.danger, fontSize: 14, lineHeight: 20 },
  button: { minHeight: 56, borderRadius: 28, paddingHorizontal: 24, paddingVertical: 16, backgroundColor: A.primary, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: A.onPrimary, fontSize: 16, lineHeight: 22, fontWeight: '600', textAlign: 'center' },
  feedback: { backgroundColor: A.soft, borderRadius: 20, padding: 16, gap: 4 },
  feedbackError: { backgroundColor: A.dangerSoft },
  feedbackTitle: { color: A.primary, fontSize: 16, fontWeight: '600' },
  feedbackMessage: { color: A.text, fontSize: 14, lineHeight: 20 },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.65 },
});
