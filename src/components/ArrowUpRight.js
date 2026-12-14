import Svg, { Path } from 'react-native-svg';
import { homeTokens } from '../theme/home';

export default function ArrowUpRight() {
  return <Svg width={18} height={18} viewBox="0 0 24 24" fill="none"
    stroke={homeTokens.secondary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
    accessible={false} focusable={false}>
    <Path d="M17 7l-10 10" />
    <Path d="M8 7l9 0l0 9" />
  </Svg>;
}
