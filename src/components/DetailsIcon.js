import Svg, { Path } from 'react-native-svg';
import { homeTokens } from '../theme/home';

// Información que se despliega aquí, no navegación a otra pantalla.
export default function DetailsIcon() {
  return <Svg width={18} height={18} viewBox="0 0 24 24" fill="none"
    stroke={homeTokens.secondary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
    accessible={false} focusable={false}>
    <Path d="M7 6h10" />
    <Path d="M4 12h16" />
    <Path d="M7 12h13" />
    <Path d="M7 18h10" />
  </Svg>;
}
