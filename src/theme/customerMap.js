import { StyleSheet } from 'react-native';
import { customerHomeTokens } from './customerHome';

// Mapa del cliente: misma identidad que Inicio y Buscar, sin valores sueltos
// en la pantalla. Solo se usa en Mapa; no cambia el mapa del personal.
const C = customerHomeTokens;

export const customerMapStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.background },
  scroll: { flex: 1 },
  content: { padding: C.space.large, gap: C.space.large, paddingBottom: 24 },
  group: { backgroundColor: C.surface, borderRadius: 24, paddingHorizontal: 16 },
  sectionTitle: { color: C.text, fontSize: 18, fontWeight: '600' },
  row: { paddingVertical: 20, gap: 12 },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
  shelf: { borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 16, gap: 4 },
  selected: { borderWidth: 2, borderColor: C.primary },
  name: { color: C.text, fontSize: 17, lineHeight: 24, fontWeight: '600' },
  detail: { color: C.secondary, fontSize: 14, lineHeight: 20 },
  count: { color: C.text, fontSize: 14, lineHeight: 20 },
  notice: { backgroundColor: C.surface, borderRadius: 24, padding: 20, gap: 12 },
  noticeError: { backgroundColor: C.errorSoft, borderWidth: 1, borderColor: C.errorMuted,
    borderRadius: 16, padding: 16, gap: 12 },
  errorText: { color: C.errorInk, fontSize: 14, lineHeight: 20 },
});
