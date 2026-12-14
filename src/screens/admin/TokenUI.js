import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import { useSafeInsets } from '../../components/safeArea';
import { useClipboardCopy } from '../../utils/useClipboardCopy';
import { tokenStyles as S } from '../../theme/tokens';
import { homeTokens as T } from '../../theme/home';

// Marco y controles compartidos por Claves de registro.
export function TokenPage({ go, children, busy = false }) {
  const insets = useSafeInsets();
  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver a Tienda" disabled={busy}
          onPress={() => go('panel')} style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
          <AccountIcon name="back" /><Text style={S.backText}>Tienda</Text>
        </Pressable>
        <Text accessibilityRole="header" style={S.title}>Claves de registro</Text>
        <Text style={S.caption}>Claves para sumar clientes, personas y equipos a tu tienda.</Text>
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function TokenCard({ title, hint, children }) {
  return <View style={S.card}>
    {title ? <Text accessibilityRole="header" style={S.cardTitle}>{title}</Text> : null}
    {hint ? <Text style={S.cardHint}>{hint}</Text> : null}
    {children}
  </View>;
}

export function TokenNotice({ title, tone = 'soft', children }) {
  const error = tone === 'error';
  const warning = tone === 'warning';
  const success = tone === 'success';
  return <View style={[S.notice, error && S.noticeError, warning && S.noticeWarning, success && S.noticeSuccess]}
    accessibilityLiveRegion="polite">
    {title ? <Text style={[S.noticeTitle, error && S.noticeErrorTitle, warning && S.noticeWarningTitle,
      success && S.noticeSuccessTitle]}>{title}</Text> : null}
    {children ? <Text style={[S.noticeText, error && S.noticeErrorText, warning && S.noticeWarningText,
      success && S.noticeSuccessText]}>{children}</Text> : null}
  </View>;
}

export function TokenAction({ children, onPress, secondary = false, loading = false, disabled = false }) {
  const off = disabled || loading;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy: loading }}
    disabled={off} onPress={onPress}
    style={({ pressed }) => [S.action, secondary && S.actionSecondary, off && S.disabled, pressed && S.pressed]}>
    <Text style={[S.actionText, secondary && S.actionSecondaryText]}>{children}</Text>
  </Pressable>;
}

export function TokenCode({ code, label = 'CÓDIGO ACTIVO', emptyText }) {
  const { copied, copy } = useClipboardCopy();
  if (!code) return <View style={S.codeBox}>
    <Text style={S.codeEmpty}>{emptyText}</Text>
  </View>;
  return <View style={S.codeBox}>
    <Text style={S.codeLabel}>{label}</Text>
    <Text selectable accessibilityLabel={`Código ${code}`} style={S.codeValue}>{code}</Text>
    <TokenAction secondary onPress={() => copy(code)}>{copied ? 'Código copiado' : 'Copiar código'}</TokenAction>
  </View>;
}

export function TokenField({ label, value, onChangeText, hint, editable = true, autoCapitalize = 'none' }) {
  const [focused, setFocused] = useState(false);
  return <View style={S.field}>
    <Text style={S.fieldLabel}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} editable={editable}
      autoCapitalize={autoCapitalize} autoCorrect={false} onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)} style={[S.input, focused && { borderColor: T.primary }]} />
    {hint ? <Text style={S.fieldHint}>{hint}</Text> : null}
  </View>;
}

export function TokenChoices({ options, value, onChange, disabled = false }) {
  return <View style={S.choices}>{options.map(([id, label]) => {
    const active = value === id;
    return <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: active, disabled }}
      disabled={disabled} onPress={() => onChange(id)}
      style={({ pressed }) => [S.choice, active && S.choiceSelected, disabled && S.disabled, pressed && S.pressed]}>
      <Text style={[S.choiceText, active && S.choiceTextSelected]}>{label}</Text>
    </Pressable>;
  })}</View>;
}

export function TokenLoading({ children }) {
  return <View style={S.loading}>
    <ActivityIndicator size="small" color={T.primary} />
    <Text style={S.loadingText}>{children}</Text>
  </View>;
}

// Panel de la clave recién emitida. Se muestra una sola vez; no se ofrece
// cerrarlo por accidente sin haberlo copiado.
export function TokenSheet({ visible, title, token, idLabel, id, detail, onClose }) {
  const insets = useSafeInsets();
  const [notice, setNotice] = useState('');
  const { copied, copy } = useClipboardCopy();
  const close = () => { setNotice(''); onClose(); };
  const copyToken = async () => {
    if (!await copy(token)) setNotice('No se pudo copiar. Mantén presionada la clave para seleccionarla.');
  };
  return <Modal visible={visible} transparent animationType="fade"
    onRequestClose={() => setNotice('Guarda la clave y pulsa «Ya la guardé» para continuar.')}>
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={insets.top} style={{ flex: 1 }}>
      <Pressable style={S.modalLayer} onPress={() => {}} accessible={false}>
        <Pressable style={S.modal} onPress={(event) => event.stopPropagation()} accessible={false}
          accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={S.modalScroll}>
            <Text style={S.modalTitle}>{title}</Text>
            <Text style={S.tokenDetail}>Selecciona y copia esta clave. El servidor guarda solo su huella y no podrá mostrarla otra vez.</Text>
            <Text selectable style={S.tokenValue}>{token}</Text>
            <TokenAction secondary onPress={copyToken}>{copied ? 'Clave copiada' : 'Copiar clave'}</TokenAction>
            {id ? <Text selectable style={S.tokenMeta}>{idLabel}: {id}</Text> : null}
            <Text style={S.tokenDetail}>{detail}</Text>
            {notice ? <TokenNotice tone="warning" title="Antes de cerrar">{notice}</TokenNotice> : null}
            <TokenAction onPress={close}>Ya la guardé</TokenAction>
          </ScrollView>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  </Modal>;
}
