import { StyleSheet } from 'react-native';
import { homeTokens as T } from './home';

// Solo para Inicio de sesión. No cambia Registro, Recuperación ni otras vistas.
export const authTokens = {
  background: T.background,
  surface: T.surface,
  text: T.text,
  secondary: T.secondary,
  primary: T.primary,
  border: T.border,
  soft: T.soft,
  errorSoft: T.errorSoft,
  errorMuted: T.errorMuted,
  errorInk: T.errorInk,
  onPrimary: T.onPrimary,
  onPrimarySecondary: T.onPrimarySecondary,
  space: T.space,
};

const A = authTokens;
export const authStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: A.background },
  scroll: { flex: 1 },
  content: { padding: A.space.large, paddingBottom: A.space.bottom, gap: A.space.large, flexGrow: 1 },
  header: { gap: 4, alignItems: 'flex-start' },
  logo: { width: 200, height: 79, maxWidth: '100%' },
  brandNote: { color: A.secondary, fontSize: 14, lineHeight: 20 },
  intro: { gap: A.space.small },
  title: { color: A.text, fontSize: 32, lineHeight: 38, fontWeight: '600', letterSpacing: -1 },
  titleCompact: { color: A.text, fontSize: 28, lineHeight: 34, fontWeight: '600', letterSpacing: -0.8 },
  subtitle: { color: A.secondary, fontSize: 16, lineHeight: 22 },
  sectionLabel: { color: A.secondary, fontSize: 14, fontWeight: '600' },
  card: { backgroundColor: A.surface, borderRadius: 24, padding: A.space.large, gap: A.space.medium },
  fieldGroup: { gap: A.space.small },
  label: { color: A.text, fontSize: 14, fontWeight: '600' },
  input: {
    minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: A.border,
    backgroundColor: A.surface, paddingHorizontal: A.space.medium, color: A.text, fontSize: 16,
  },
  inputFocused: { borderColor: A.primary },
  passwordRow: { flexDirection: 'row', alignItems: 'center' },
  passwordInput: { flex: 1, paddingRight: 96 },
  visibility: {
    position: 'absolute', right: 0, minWidth: 48, minHeight: 48,
    justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8,
  },
  visibilityText: { color: A.primary, fontSize: 14, fontWeight: '600' },
  forgot: { alignSelf: 'flex-end', minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  forgotText: { color: A.primary, fontSize: 14, fontWeight: '600' },
  notice: { backgroundColor: A.errorSoft, borderWidth: 1, borderColor: A.errorMuted, borderRadius: 16, padding: A.space.medium },
  noticeText: { color: A.errorInk, fontSize: 14, lineHeight: 20 },
  primary: {
    backgroundColor: A.primary, minHeight: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: A.space.large,
  },
  primaryText: { color: A.onPrimary, fontSize: 16, fontWeight: '600' },
  busyText: { color: A.onPrimarySecondary },
  switchRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: A.space.small, minHeight: 48 },
  switchText: { color: A.secondary, fontSize: 14 },
  link: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  linkText: { color: A.primary, fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.65 },
});
