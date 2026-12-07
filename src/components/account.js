import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BottomNav } from './layout';
import ArrowUpRight from './ArrowUpRight';
import { useSafeInsets } from './safeArea';
import { accountStyles as S, accountTokens as T } from '../theme/account';
import { roleLabel } from '../utils/validation';

const ICONS = {
  person: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],
  bell: ['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9', 'M10 21h4'],
  lock: ['M5 11h14v10H5z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  store: ['M3 10l2-7h14l2 7', 'M3 10h18', 'M5 10v11h14V10', 'M9 21v-7h6v7'],
  key: ['M15 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8', 'M11 11H3', 'M3 11v4', 'M7 11v3'],
  people: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  back: ['M19 12H5', 'M12 19l-7-7 7-7'],
  shelves: ['M4 3v18', 'M20 3v18', 'M4 9h16', 'M4 16h16', 'M7 4h4v5H7z', 'M13 11h4v5h-4z'],
  map: ['M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z', 'M9 3v15', 'M15 6v15'],
  light: ['M9 18h6', 'M10 21h4', 'M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 3H9c0-1 0-2-1-3'],
  levels: ['M4 20V10', 'M12 20V4', 'M20 20v-7'],
  products: ['M3 7l9-4 9 4v10l-9 4-9-4z', 'M3 7l9 4 9-4', 'M12 11v10'],
  promotions: ['M20 12l-8 8-8-8V4h8z', 'M7.5 7.5h.01'],
  equipment: ['M4 4h16v13H4z', 'M9 21h6', 'M12 17v4'],
  history: ['M3 11a9 9 0 1 1 2 7', 'M3 4v7h7', 'M12 7v5l3 2'],
};

export function AccountIcon({ name, danger = false }) {
  return <Svg width={20} height={20} viewBox="0 0 24 24" fill="none"
    stroke={danger ? T.danger : T.primary} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
    accessible={false} focusable={false}>
    {(ICONS[name] || ICONS.person).map(d => <Path key={d} d={d} />)}
  </Svg>;
}

export function AccountPage({
  title, children, go, back = false, busy = false,
  nav: Nav = BottomNav, active = 'settings', backRoute = 'settings', onBack, backLabel = 'Mi cuenta',
}) {
  const insets = useSafeInsets();
  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[S.content, { paddingBottom: S.content.paddingBottom + insets.bottom }]}>
      <View style={S.header}>
        {back ? <Pressable accessibilityRole="button" accessibilityLabel={`Volver a ${backLabel}`}
          disabled={busy} onPress={onBack || (() => go(backRoute))} style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
          <AccountIcon name="back" /><Text style={S.backText}>{backLabel}</Text>
        </Pressable> : null}
        <Text accessibilityRole="header" style={S.title}>{title}</Text>
      </View>
      {children}
    </ScrollView>
    <Nav active={active} go={go} appearance="soft" disabled={busy} />
  </View>;
}

export function AccountIdentity({ user }) {
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ');
  const initials = [user?.first_name, user?.last_name].filter(Boolean).map(part => part.trim().charAt(0)).join('').toUpperCase();
  return <View style={S.identity}>
    <View style={S.avatar} accessible={false}>
      {initials ? <Text style={S.initials}>{initials}</Text> : <AccountIcon name="person" />}
    </View>
    {name ? <Text style={S.name}>{name}</Text> : null}
    {user?.email ? <Text style={S.email}>{user.email}</Text> : null}
    {user?.role || user?.is_superuser ? <Text style={S.role}>{roleLabel(user)}</Text> : null}
  </View>;
}

export function AccountSection({ title, children }) {
  return <View style={S.section}>
    <Text accessibilityRole="header" style={S.sectionTitle}>{title}</Text>
    <View style={S.group}>{children}</View>
  </View>;
}

export function AccountRow({ label, detail, icon, onPress, last = false }) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [S.row, !last && S.separator, pressed && S.pressed]}>
    <View style={S.iconWrap}><AccountIcon name={icon} /></View>
    <View style={S.rowBody}>
      <Text style={S.rowLabel}>{label}</Text>
      {detail ? <Text style={S.detail}>{detail}</Text> : null}
    </View>
    <ArrowUpRight />
  </Pressable>;
}

// Confirmación compartida: personal y cliente usan la misma pieza. La acción
// sensible conserva su confirmación, con rojo suave y siempre acompañado de
// texto. No cambia sesión, permisos ni el método de cierre existente.
export function LogoutConfirm({ onConfirm, onCancel, busy = false }) {
  return <View style={S.confirmGroup}>
    <View style={S.confirmCard}>
      <AccountIcon name="logout" danger />
      <Text accessibilityRole="header" style={S.confirmTitle}>¿Quieres cerrar sesión?</Text>
      <Text style={S.detail}>Tendrás que iniciar sesión de nuevo para volver a entrar a SelfIQ.</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }}
      disabled={busy} onPress={onConfirm} style={({ pressed }) => [S.confirmAction, busy && S.disabled, pressed && S.pressed]}>
      <AccountIcon name="logout" danger />
      <Text style={[S.rowLabel, S.dangerText]}>Sí, cerrar sesión</Text>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }}
      disabled={busy} onPress={onCancel} style={({ pressed }) => [S.confirmCancel, busy && S.disabled, pressed && S.pressed]}>
      <Text style={S.confirmCancelText}>Cancelar</Text>
    </Pressable>
  </View>;
}

export function AccountField({ label, error, hint, ...props }) {
  const [focused, setFocused] = useState(false);
  return <View style={S.field}>
    <Text style={S.fieldLabel}>{label}</Text>
    <TextInput accessibilityLabel={label} {...props} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={[S.input, focused && S.inputFocused, Boolean(error) && S.inputError, props.editable === false && S.disabled]} />
    {error ? <Text accessibilityRole="alert" style={S.fieldError}>{error}</Text>
      : hint ? <Text style={S.detail}>{hint}</Text> : null}
  </View>;
}

export function AccountSave({ onPress, loading }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: loading, busy: loading }}
    disabled={loading} onPress={onPress} style={({ pressed }) => [S.button, loading && S.disabled, pressed && S.pressed]}>
    <Text style={S.buttonText}>{loading ? 'Guardando…' : 'Guardar cambios'}</Text>
  </Pressable>;
}
