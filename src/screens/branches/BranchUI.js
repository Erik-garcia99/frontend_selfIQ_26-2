import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import BranchSwitcher from '../../components/BranchSwitcher';
import BranchStatusIcon from '../../components/BranchStatusIcon';
import ChevronDownIcon from '../../components/ChevronDownIcon';
import { useSafeInsets } from '../../components/safeArea';
import { useClipboardCopy } from '../../utils/useClipboardCopy';
import { branchStyles as B, branchTokens as T } from '../../theme/branch';

// Marco y controles compartidos por Información de la tienda y Agregar tienda.
export function BranchPage({
  go, children, busy = false, caption,
  title = 'Información de la tienda', back = 'panel', backLabel = 'Tienda',
  showBranchSwitcher = true,
}) {
  const insets = useSafeInsets();
  return <View style={B.page}>
    <ScrollView style={B.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[B.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={B.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Volver a ${backLabel}`} disabled={busy}
          onPress={() => go(back)} style={({ pressed }) => [B.back, busy && B.disabled, pressed && B.pressed]}>
          <AccountIcon name="back" /><Text style={B.backText}>{backLabel}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={B.title}>{title}</Text>
        {caption ? <Text style={B.caption}>{caption}</Text> : null}
        {showBranchSwitcher ? <BranchSwitcher appearance="home" /> : null}
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function BranchCard({ title, hint, children }) {
  return <View style={B.card}>
    {title ? <Text accessibilityRole="header" style={B.cardTitle}>{title}</Text> : null}
    {hint ? <Text style={B.cardHint}>{hint}</Text> : null}
    {children}
  </View>;
}

export function BranchField({ label, value, onChangeText, placeholder, keyboardType, autoCapitalize, error, disabled, multiline = false, style }) {
  const [focused, setFocused] = useState(false);
  return <View style={[B.field, style]}>
    <Text style={B.fieldLabel}>{label}</Text>
    <TextInput accessibilityLabel={label} accessibilityHint={error || undefined}
      value={value} onChangeText={onChangeText} placeholder={placeholder}
      placeholderTextColor={T.secondary} editable={!disabled}
      keyboardType={keyboardType} autoCapitalize={autoCapitalize}
      multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={[B.input, focused && B.inputFocused, error && B.inputError, multiline && { minHeight: 88 }]} />
    {error ? <Text style={B.fieldError} accessibilityLiveRegion="polite">{error}</Text> : null}
  </View>;
}

export function BranchChoices({ options, isSelected, onSelect, disabled = false, label }) {
  return <View style={B.choices} accessibilityLabel={label}>
    {options.map((option) => {
      const key = typeof option === 'string' ? option : option.id;
      const text = typeof option === 'string' ? option : option.short || option.name;
      const active = isSelected(option);
      return <Pressable key={key} accessibilityRole="button"
        accessibilityState={{ selected: active, disabled }} disabled={disabled}
        onPress={() => onSelect(option)}
        style={({ pressed }) => [B.choice, active && B.choiceSelected, disabled && B.disabled, pressed && B.pressed]}>
        <Text style={[B.choiceText, active && B.choiceTextSelected]}>{text}</Text>
      </Pressable>;
    })}
  </View>;
}

export function BranchToggle({ label, value, onValueChange, disabled = false }) {
  return <View style={[B.toggle, disabled && B.disabled]}>
    <Text style={B.toggleLabel}>{label}</Text>
    <Switch accessibilityLabel={label} value={value} onValueChange={onValueChange} disabled={disabled}
      trackColor={{ false: T.border, true: T.primary }} thumbColor={T.surface} ios_backgroundColor={T.border} />
  </View>;
}

// Estado visible con símbolo, color y palabra: nunca solo color.
export function BranchStatus({ state, text, detail }) {
  const open = state === 'open';
  const warning = state === 'warning';
  return <View style={[B.status, open && B.statusOpen, warning && B.statusWarning]} accessibilityLiveRegion="polite">
    <View style={[B.statusSymbol, open && B.statusOpenSymbol, warning && B.statusWarningSymbol]}>
      <BranchStatusIcon state={state} />
    </View>
    <View style={B.statusBody}>
      <Text style={B.statusText}>{text}</Text>
      {detail ? <Text style={B.statusDetail}>{detail}</Text> : null}
    </View>
  </View>;
}

export function BranchTimeZone({ value, options, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const current = options.find((zone) => zone.value === value)?.label || value;
  return <View style={B.field}>
    <Text style={B.fieldLabel}>Zona horaria</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open, disabled }} disabled={disabled}
      onPress={() => setOpen((wasOpen) => !wasOpen)}
      style={({ pressed }) => [B.tzTrigger, disabled && B.disabled, pressed && B.pressed]}>
      <Text style={B.tzLabel}>{current}</Text>
      <View style={open && B.tzRotated}><ChevronDownIcon /></View>
    </Pressable>
    {open ? <View style={B.tzList}>
      {options.map((zone) => {
        const selected = zone.value === value;
        return <Pressable key={zone.value} accessibilityRole="button" accessibilityState={{ selected }}
          onPress={() => { onChange(zone.value); setOpen(false); }}
          style={({ pressed }) => [B.tzOption, selected && B.tzOptionSelected, pressed && B.pressed]}>
          <Text style={[B.tzOptionText, selected && B.tzOptionTextSelected]}>{zone.label}</Text>
        </Pressable>;
      })}
    </View> : null}
  </View>;
}

export function BranchNotice({ title, tone = 'soft', children }) {
  const error = tone === 'error';
  return <View style={[B.notice, error && B.noticeError]} accessibilityLiveRegion="polite">
    <Text style={[B.noticeTitle, error && B.noticeErrorTitle]}>{title}</Text>
    {children ? <Text style={[B.noticeText, error && B.noticeErrorText]}>{children}</Text> : null}
  </View>;
}

export function BranchLoading({ children }) {
  return <View style={B.center}>
    <ActivityIndicator size="small" color={T.primary} />
    <Text style={B.loadingText}>{children}</Text>
  </View>;
}

export function BranchAction({ children, onPress, loading = false, disabled = false, secondary = false, loadingLabel = 'Guardando…' }) {
  const off = disabled || loading;
  return <Pressable accessibilityRole="button"
    accessibilityState={{ disabled: off, busy: loading }} disabled={off} onPress={onPress}
    style={({ pressed }) => [B.action, secondary && B.actionSecondary, off && B.disabled, pressed && B.pressed]}>
    <Text style={[B.actionText, secondary && B.actionSecondaryText]}>{loading ? loadingLabel : children}</Text>
  </Pressable>;
}

// Clave recién emitida: se muestra una sola vez y no se cierra por accidente
// sin que la persona la haya copiado.
export function BranchTokenSheet({ visible, title, token, idLabel, id, detail, onClose }) {
  const insets = useSafeInsets();
  const [notice, setNotice] = useState('');
  const { copied, copy } = useClipboardCopy();
  const close = () => { setNotice(''); onClose(); };
  const copyToken = async () => {
    if (!await copy(token)) setNotice('No se pudo copiar. Mantén presionada la clave para seleccionarla.');
  };
  return <Modal visible={visible} transparent animationType="fade"
    onRequestClose={() => setNotice('Guarda la clave y pulsa «Ya la guardé» para continuar.')}>
    <View style={[B.modalLayer, { paddingBottom: 16 + insets.bottom }]}>
      <Pressable style={B.modalBackdrop} onPress={() => {}} accessible={false} />
      <View style={B.modal} accessible={false} accessibilityViewIsModal>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={B.modalScroll}>
          <Text style={B.modalTitle}>{title}</Text>
          <Text style={B.modalDetail}>Selecciona y copia esta clave. El servidor guarda solo su huella y no podrá mostrarla otra vez.</Text>
          <Text selectable style={B.tokenValue}>{token}</Text>
          <BranchAction secondary onPress={copyToken}>{copied ? 'Clave copiada' : 'Copiar clave'}</BranchAction>
          {id ? <Text selectable style={B.tokenMeta}>{idLabel}: {id}</Text> : null}
          <Text style={B.modalDetail}>{detail}</Text>
          {notice ? <BranchNotice tone="error" title="Antes de cerrar">{notice}</BranchNotice> : null}
          <BranchAction onPress={close}>Ya la guardé</BranchAction>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
