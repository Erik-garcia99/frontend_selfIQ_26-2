import Svg, { Path } from 'react-native-svg';
import { homeTokens } from '../theme/home';

// Icono aportado por el usuario para «más categorías». Se adapta al lenguaje
// de trazo aprobado: 18 × 18, lienzo 0 0 24 24, trazo redondeado y color de token.
export default function ChevronDownIcon() {
  return <Svg width={18} height={18} viewBox="0 0 24 24" fill="none"
    stroke={homeTokens.secondary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
    accessible={false} focusable={false}>
    <Path d="M12 15L7 10H17l-5 5Z" />
  </Svg>;
}
