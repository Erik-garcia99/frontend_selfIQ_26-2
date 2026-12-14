import { Pressable, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { accountTokens as T } from '../../theme/account';
import { mapStyles as S } from '../../theme/maps';

export default function MapFigureActions({ handles, elementId, onRemove, onDuplicate, disabled = false }) {
  return handles.filter(handle => handle.action !== 'resize').map(handle => {
    const remove = handle.action === 'remove';
    const action = remove ? onRemove : onDuplicate;
    return <Pressable key={handle.action} accessibilityRole="button"
      accessibilityLabel={remove ? 'Eliminar figura seleccionada' : 'Duplicar figura seleccionada'}
      accessibilityState={{ disabled: disabled || !action }} disabled={disabled || !action}
      onPress={() => { if (!disabled) action?.(elementId); }}
      style={[S.figureTarget, { left: handle.x - 24, top: handle.y - 24 }]}>
      <View style={[S.figureAction, remove && S.figureRemove]}>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none"
          stroke={remove ? T.danger : T.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
          accessible={false}>
          {remove ? <Path d="M6 6l12 12M18 6L6 18" /> : <>
            <Rect x={8} y={8} width={12} height={12} rx={2} />
            <Path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
          </>}
        </Svg>
      </View>
    </Pressable>;
  });
}
