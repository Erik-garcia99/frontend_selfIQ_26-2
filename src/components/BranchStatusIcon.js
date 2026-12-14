import Svg, { Path } from 'react-native-svg';
import { branchTokens } from '../theme/branch';

// Iconos de estado del horario: mismo lienzo y trazo que el resto de la app.
// Siempre se muestran junto a una palabra, nunca como único indicador.
const PATHS = {
  open: ['M5 12l4 4 10-10'],
  closed: ['M6 12h12'],
  warning: ['M12 7v6', 'M12 17h.01'],
  neutral: ['M6 12h12'],
};

export default function BranchStatusIcon({ state = 'neutral' }) {
  const color = state === 'open' ? branchTokens.onPrimary
    : state === 'warning' ? branchTokens.warningInk
      : branchTokens.secondary;
  return <Svg width={16} height={16} viewBox="0 0 24 24" fill="none"
    stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
    accessible={false} focusable={false}>
    {(PATHS[state] || PATHS.neutral).map((d) => <Path key={d} d={d} />)}
  </Svg>;
}
