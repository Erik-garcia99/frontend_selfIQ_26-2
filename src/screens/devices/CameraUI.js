import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import ArrowUpRight from '../../components/ArrowUpRight';
import { useSafeInsets } from '../../components/safeArea';
import { shelvesStyles as S } from '../../theme/shelves';
import { devicesListStyles as D } from '../../theme/devicesList';
import { cameraStyles as C } from '../../theme/camera';
import { homeTokens as T } from '../../theme/home';
import { DevicesAction, DevicesNotice } from './DevicesUI';

export function CameraPage({ go, title, subtitle, back = 'registered-devices', busy = false, children }) {
  const insets = useSafeInsets();
  const backLabel = back === 'registered-devices' ? 'Equipos' : 'Cámara';
  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Volver a ${backLabel}`} disabled={busy}
          onPress={() => go(back)}
          style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
          <AccountIcon name="back" /><Text style={S.backText}>{backLabel}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={S.title}>{title}</Text>
        {subtitle ? <Text style={S.detail}>{subtitle}</Text> : null}
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function CameraAction({ variant, ...props }) {
  if (variant !== 'danger') return <DevicesAction {...props} secondary={variant === 'light' || props.secondary} />;
  const off = props.disabled || props.loading;
  return <Pressable accessibilityRole="button" disabled={off} accessibilityState={{ disabled: off, busy: !!props.loading }}
    onPress={props.onPress} style={({ pressed }) => [S.action, C.dangerAction, off && S.disabled, pressed && S.pressed]}>
    <Text style={C.dangerActionText}>{props.loading ? props.loadingLabel || 'Procesando…' : props.children}</Text>
  </Pressable>;
}

export function CameraNotice({ title, children }) {
  return <DevicesNotice title={title}>{children}</DevicesNotice>;
}

export function CameraError({ message }) {
  return message ? <DevicesNotice tone="error" title={message} /> : null;
}

export function CameraHeading({ children }) {
  return <Text accessibilityRole="header" style={C.heading}>{children}</Text>;
}

export function CameraLoad({ state, children }) {
  if (state.loading) return <View style={C.progress}><ActivityIndicator color={T.primary} /><Text style={C.copy}>Cargando…</Text></View>;
  if (state.error) return <><CameraError message="No pudimos cargar la información." /><CameraAction variant="light" onPress={state.reload}>Reintentar</CameraAction></>;
  return children;
}

export function CameraSheet({ title, children, onClose, busy = false }) {
  const insets = useSafeInsets();
  return <Modal transparent animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}>
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={insets.top} style={C.sheetBackdrop}>
      <View style={[C.sheetPanel, { paddingBottom: 16 + insets.bottom }]} accessibilityViewIsModal>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="none" contentContainerStyle={C.section}>
          <CameraHeading>{title}</CameraHeading>
          {children}
          <CameraAction variant="light" disabled={busy} onPress={onClose}>Cerrar</CameraAction>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

export function CameraLink({ label, detail, onPress, separated = false }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [C.link, separated && D.separator, pressed && S.pressed]}>
    <View style={C.linkBody}>
      <Text style={C.linkTitle}>{label}</Text>
      {detail ? <Text style={C.copy}>{detail}</Text> : null}
    </View>
    <ArrowUpRight />
  </Pressable>;
}
