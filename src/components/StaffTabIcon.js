import Svg, { Path } from 'react-native-svg';
import { homeTokens } from '../theme/home';

const paths = {
  home: ['M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z'],
  panel: ['M3 10l2-7h14l2 7', 'M3 10h18', 'M5 10v11h14V10', 'M9 21v-7h6v7'],
  alerts: ['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9', 'M10 21h4'],
  settings: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],
};

export default function StaffTabIcon({ name, color = homeTokens.primary }) {
  return <Svg width={22} height={22} viewBox="0 0 24 24" fill="none"
    stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
    accessible={false} focusable={false}>
    {(paths[name] || []).map(d => <Path key={d} d={d} />)}
  </Svg>;
}
