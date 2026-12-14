import { ActivityIndicator, Pressable, Switch, Text, View } from 'react-native';
import DetailsIcon from './DetailsIcon';
import { accountStyles as S, accountTokens as T } from '../theme/account';
import { accountOptionsStyles as O } from '../theme/accountOptions';

export function AccountAction({ children, onPress, loading = false, disabled = false, secondary = false }) {
  const off = disabled || loading;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy: loading }}
    disabled={off} onPress={onPress}
    style={({ pressed }) => [S.button, secondary && O.secondary, off && S.disabled, pressed && S.pressed]}>
    <Text style={[S.buttonText, secondary && O.secondaryText]}>{loading ? 'Guardando…' : children}</Text>
  </Pressable>;
}

export function AccountFeedback({ message, error = false }) {
  if (!message) return null;
  return <View accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite"
    style={[O.notice, error && O.noticeError]}>
    <Text style={[O.message, error && O.errorMessage]}>{message}</Text>
  </View>;
}

export function AccountLoading({ label }) {
  return <View style={O.progress} accessibilityRole="progressbar" accessibilityLabel={label}
    accessibilityState={{ busy: true }}>
    <ActivityIndicator color={T.primary} /><Text style={S.detail}>{label}</Text>
  </View>;
}

export function AccountToggle({ label, value, onChange, disabled, last }) {
  return <Pressable accessibilityRole="switch" accessibilityLabel={label}
    accessibilityState={{ checked: value, disabled }} disabled={disabled}
    onPress={() => onChange(!value)}
    style={({ pressed }) => [O.toggle, !last && S.separator, disabled && S.disabled, pressed && S.pressed]}>
    <Text style={O.toggleLabel}>{label}</Text>
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      <Switch accessible={false} focusable={false} value={value} disabled={disabled}
        trackColor={{ false: T.border, true: T.primary }} thumbColor={T.surface}
        ios_backgroundColor={T.border} onValueChange={onChange} />
    </View>
  </Pressable>;
}

export function AccountHelp({ label, open, onPress, disabled }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded: open, disabled }}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [O.disclosure, disabled && S.disabled, pressed && S.pressed]}>
    <Text style={O.disclosureText}>{label}</Text><DetailsIcon />
  </Pressable>;
}
