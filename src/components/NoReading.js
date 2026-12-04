import Svg, { Path } from 'react-native-svg';
import { homeTokens } from '../theme/home';

export default function NoReading({ color = homeTokens.secondary, size = 24 }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
    accessible={false} focusable={false}>
    <Path d="M5 12h2" />
    <Path d="M17 12h2" />
    <Path d="M11 12h2" />
  </Svg>;
}
