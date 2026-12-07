import Svg, { Path } from 'react-native-svg';
import { feedbackTokens as T } from '../theme/feedback';

// Símbolos del resultado: mismo lienzo y trazo que el resto de iconos.
// Siempre acompañan a un título, nunca van solos.
const PATHS = {
  success: ['M5 12l4 4 10-10'],
  error: ['M12 7v6', 'M12 17h.01'],
  warning: ['M12 7v6', 'M12 17h.01'],
  info: ['M12 11v6', 'M12 7h.01'],
};
const COLORS = {
  success: T.ok,
  error: T.errorMuted,
  warning: T.warningInk,
  info: T.primary,
};

export default function FeedbackIcon({ variant = 'success' }) {
  return <Svg width={24} height={24} viewBox="0 0 24 24" fill="none"
    stroke={COLORS[variant] || T.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
    accessible={false} focusable={false}>
    {(PATHS[variant] || PATHS.info).map((d) => <Path key={d} d={d} />)}
  </Svg>;
}
