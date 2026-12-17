import { useState } from 'react';
import { Image, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { colors as C } from '../theme/colors';
import { layoutStyles as L } from '../theme/layout';
import { clientNavIcons } from '../theme/assets';
import { useSafeInsets } from './safeArea';
import { useAlertBadge } from '../utils/useAlertBadge';
import { badgeLabel } from '../utils/alertBadgeModel';
import { homeStyles as H, homeTokens as T } from '../theme/home';
import { styles as legacyNavStyles } from '../theme/styles';
import { STAFF_TABS, staffBackLabel } from '../utils/staffNavigation';
import StaffTabIcon from './StaffTabIcon';
import HeartIcon from './HeartIcon';
import ArrowUpRight from './ArrowUpRight';
import { controlStyles as U } from '../theme/controls';

// Primitivas del rediseño. Todo lo que sigue está medido sobre los frames de
// Figma: contenedor 374, filas de 58, campos de 52/73, radios 16/20/24.

export function BottomNav({ go, active, appearance, disabled = false }) {
  const soft = appearance === 'soft';
  const floating = appearance === 'floating';
  const { count, markSeen } = useAlertBadge();
  return <View style={soft ? H.navigation : floating ? legacyNavStyles.nav : L.nav}>{STAFF_TABS.map(([id, label]) => {
    const badge = id === 'alerts' ? badgeLabel(count) : '';
    return <Pressable key={id} accessibilityRole="button"
      disabled={disabled} accessibilityState={{ selected: active === id, disabled }}
      accessibilityLabel={badge ? `${label}, ${count} nuevas` : label}
      onPress={() => { if (disabled) return; if (id === 'alerts') markSeen(); go?.(id); }}
      style={soft ? H.navItem : floating ? [legacyNavStyles.navItem, active === id && legacyNavStyles.navSelected] : L.navItem}>
      {soft ? <View style={[H.navIconWrap, active === id && H.navSelected]}><StaffTabIcon name={id} /></View>
        : <StaffTabIcon name={id} color={active === id ? C.navActive : C.navIdle} />}
      <Text style={soft ? [H.navText, active === id && H.navTextSelected]
        : floating ? legacyNavStyles.navText : [L.navText, active === id && L.navTextActive]}>{label}</Text>
      {badge ? <View style={L.navBadge}><Text style={L.navBadgeText}>{badge}</Text></View> : null}
    </Pressable>;
  })}</View>;
}

export function ClientBottomNav({ go, active, appearance, disabled = false }) {
  const soft = appearance === 'soft';
  const tabs = [
    ['home', 'Inicio'],
    ['search', 'Buscar'],
    ['map', 'Mapa'],
    ['favorites', 'Favoritos'],
    ['profile', 'Perfil'],
  ];
  return <View style={soft ? H.navigation : L.nav}>{tabs.map(([id, label]) =>
    <Pressable key={id} accessibilityRole="button" accessibilityLabel={label}
      disabled={disabled} accessibilityState={{ selected: active === id, disabled }}
      onPress={() => { if (!disabled) go?.(id); }} style={soft ? H.navItem : L.navItem}>
      {soft ? <View style={[H.navIconWrap, active === id && H.navSelected]}>
        {id === 'favorites' ? <HeartIcon color={active === id ? C.navActive : C.navIdle} />
          : <Image source={clientNavIcons[id]} style={[L.navIcon, { tintColor: active === id ? C.navActive : C.navIdle }]} />}
      </View> : id === 'favorites' ? <HeartIcon color={active === id ? C.navActive : C.navIdle} />
        : <Image source={clientNavIcons[id]} style={[L.navIcon, { tintColor: active === id ? C.navActive : C.navIdle }]} />}
      <Text style={soft ? [H.navText, active === id && H.navTextSelected] : [L.navText, active === id && L.navTextActive]}>{label}</Text>
    </Pressable>)}</View>;
}

export function Screen({ children, go, active, nav: Nav = BottomNav, scrollEnabled = true, appearance }) {
  const insets = useSafeInsets();
  return <View style={L.screen}><ScrollView style={{ flex: 1 }} scrollEnabled={scrollEnabled} keyboardShouldPersistTaps="handled" contentContainerStyle={[L.scroll, { paddingBottom: (L.scroll.paddingBottom || 20) + insets.bottom }]}>{children}</ScrollView>
    {go && Nav ? <Nav go={go} active={active} appearance={appearance} /> : null}</View>;
}

export function ClientScreen({ children, go, active, scrollEnabled = true, appearance }) {
  return <Screen go={go} active={active} nav={ClientBottomNav} scrollEnabled={scrollEnabled} appearance={appearance}>{children}</Screen>;
}

export function AuthScreen({ children }) {
  const insets = useSafeInsets();
  return <View style={L.screen}><ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[L.authScroll, { paddingBottom: (L.authScroll.paddingBottom || 20) + insets.bottom }]}>{children}</ScrollView></View>;
}

export function Head({ title, subtitle, back, onBack, big = false }) {
  const backLabel = staffBackLabel(back);
  return <View>{back ? <Pressable accessibilityRole="button" accessibilityLabel={`Volver a ${backLabel}`} onPress={onBack} style={L.backLinkWrap}>
    <Text style={L.backLink}>‹  {backLabel}</Text></Pressable> : null}
    <Text accessibilityRole="header" style={big ? L.h1 : L.h2}>{title}</Text>
    {subtitle ? <Text style={L.subtitle}>{subtitle}</Text> : null}</View>;
}

export function Identity({ name, detail, status = 'Sesión activa' }) {
  const initials = (name || '?').split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return <View style={L.identity}>
    <View style={L.avatar}><Text style={L.avatarText}>{initials || '?'}</Text></View>
    <View style={{ flex: 1 }}>
      <Text numberOfLines={1} style={L.identityName}>{name || 'Mi cuenta'}</Text>
      {detail ? <Text numberOfLines={1} style={L.identityDetail}>{detail}</Text> : null}
      <Text style={L.identityStatus}>{status}</Text>
    </View>
  </View>;
}

export function NavRow({ label, detail, onPress, danger = false, disabled = false }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [U.row, disabled && U.disabled, pressed && U.pressed]}>
    <View style={U.rowBody}><Text style={[U.rowLabel, danger && U.errorText]}>{label}</Text>
      {detail ? <Text style={U.copy}>{detail}</Text> : null}</View>
    {danger ? null : <ArrowUpRight />}
  </Pressable>;
}

export function SectionLabel({ children }) { return <Text accessibilityRole="header" style={U.section}>{children}</Text>; }

export function TextField({ label, style, ...rest }) {
  const [focused, setFocused] = useState(false);
  return <View style={U.field}>{label ? <Text style={U.label}>{label}</Text> : null}
    <TextInput accessibilityLabel={label} placeholderTextColor={T.secondary} {...rest}
      onFocus={event => { setFocused(true); rest.onFocus?.(event); }}
      onBlur={event => { setFocused(false); rest.onBlur?.(event); }}
      style={[U.input, focused && U.inputFocused, rest.editable === false && U.disabled, style]} /></View>;
}

// Conserva el contrato de los formularios existentes con los controles actuales.
export function FieldCard({ label, value, onChangeText, placeholder, editable = true, secure = false, keyboardType = 'default', autoCapitalize = 'sentences' }) {
  if (onChangeText) return <TextField label={label} value={value} onChangeText={onChangeText}
    placeholder={placeholder} editable={editable} secureTextEntry={secure} keyboardType={keyboardType}
    autoCapitalize={autoCapitalize} />;
  return <View style={U.fieldCard}>
    <Text style={U.label}>{label}</Text>
    <Text accessibilityLabel={label} selectable style={U.readOnly}>{value ?? placeholder ?? '—'}</Text>
  </View>;
}

export function ToggleRow({ label, value, onValueChange, disabled = false }) {
  return <View style={[L.switchRow, disabled && { opacity: .55 }]}><Text style={L.switchLabel}>{label}</Text>
    <Switch accessibilityLabel={label} value={value} onValueChange={onValueChange} disabled={disabled} trackColor={{ false: C.border, true: C.navy }} thumbColor={C.field} ios_backgroundColor={C.border} /></View>;
}

export function Primary({ children, onPress, loading = false, disabled = false, variant = 'dark', tall = false, loadingLabel = 'Procesando…', accessibilityLabel }) {
  const off = disabled || loading;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
    accessibilityState={{ disabled: off, busy: loading }} disabled={off} onPress={onPress}
    style={({ pressed }) => [U.action, variant === 'light' && U.actionSecondary,
      variant === 'danger' && U.actionDanger, tall && U.actionTall, off && U.disabled, pressed && U.pressed]}>
    <Text style={[U.actionText, variant === 'light' && U.actionSecondaryText, variant === 'danger' && U.errorText]}>
      {loading ? loadingLabel : children}</Text></Pressable>;
}

export function Info({ title, text, children, tone }) {
  const content = children ?? text;
  const nodes = Array.isArray(content) ? content : [content];
  return <View style={[U.notice, tone === 'error' && U.noticeError]} accessibilityLiveRegion="polite">
    {title ? <Text style={[U.noticeTitle, tone === 'error' && U.errorText]}>{title}</Text> : null}
    {nodes.map((node, index) => {
      if (typeof node === 'number' || (typeof node === 'string' && node.trim())) {
        return <Text key={`info-text-${index}`} style={[U.copy, tone === 'error' && U.errorText]}>{node}</Text>;
      }
      return typeof node === 'string' ? null : node;
    })}</View>;
}

export function LinkButton({ children, onPress, align = 'center' }) {
  return <Pressable accessibilityRole="link" onPress={onPress} style={align === 'center' ? L.linkWrap : undefined}>
    <Text style={[L.link, align === 'right' && { textAlign: 'right' }]}>{children}</Text></Pressable>;
}

// Selector de dos o más opciones (p. ej. Cliente / Empleado en el registro).
export function ChoiceRow({ options, value, onChange, disabled = false }) {
  return <View style={L.choiceRow}>{options.map(([id, label]) =>
    <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: value === id, disabled }}
      disabled={disabled} onPress={() => onChange?.(id)}
      style={({ pressed }) => [L.choice, value === id && L.choiceActive, disabled && { opacity: .55 }, pressed && { opacity: .8 }]}>
      <Text style={[L.choiceText, value === id && L.choiceTextActive]}>{label}</Text>
    </Pressable>)}</View>;
}
