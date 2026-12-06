import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import CloudOffIcon from '../../components/CloudOffIcon';
import { useSafeInsets } from '../../components/safeArea';
import { homeTokens as T } from '../../theme/home';
import { shelvesStyles as S } from '../../theme/shelves';
import { registrationStyles as R } from '../../theme/deviceRegistration';
import { statusLabel } from './DeviceUI';

export function RegistrationPage({ go, back, busy, children }) {
  const insets = useSafeInsets();
  return <View style={S.page}>
    <KeyboardAvoidingView style={S.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
        <View style={S.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver a Equipos" disabled={busy}
            onPress={back} style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
            <AccountIcon name="back" /><Text style={S.backText}>Equipos</Text>
          </Pressable>
          <Text accessibilityRole="header" style={S.title}>Agregar equipo</Text>
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function RegistrationSteps({ step }) {
  return <View style={R.steps}>
    {['Buscar', 'Elegir', 'Agregar'].map((label, index) => <View key={label}
      accessibilityLabel={`Paso ${index + 1}: ${label}${step === index ? ', actual' : ''}`}
      style={[R.step, step === index && R.stepActive]}>
      <Text style={[R.stepText, step === index && R.stepActiveText]}>{label}</Text>
    </View>)}
  </View>;
}

export function GatewayChoice({ gateway, selected, onPress, only }) {
  const offline = gateway.online === false;
  const contents = <>
    <Text style={R.optionTitle}>{gateway.name || 'Equipo principal'}</Text>
    <View style={R.connection}>
      {offline ? <CloudOffIcon size={16} color={T.warning} /> : null}
      <Text style={offline ? R.offlineText : R.copy}>{statusLabel(gateway)}</Text>
    </View>
  </>;
  if (only) return <View style={[R.option, offline && R.offline]}>{contents}</View>;
  return <Pressable accessibilityRole="radio" accessibilityLabel={gateway.name || 'Equipo principal'}
    accessibilityState={{ checked: selected }} onPress={onPress}
    style={({ pressed }) => [R.option, selected && R.selected, offline && R.offline, pressed && S.pressed]}>
    {contents}
  </Pressable>;
}

export function RegistrationProgress({ title, children }) {
  return <View style={R.progress} accessibilityRole="progressbar" accessibilityLabel={title} accessibilityState={{ busy: true }}>
    <ActivityIndicator color={T.primary} />
    <Text style={R.heading}>{title}</Text>
    <Text style={R.copy}>{children}</Text>
  </View>;
}
