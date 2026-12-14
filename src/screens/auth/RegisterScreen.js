import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { loginLogo } from '../../theme/assets';
import { FeedbackDialog } from '../../components/FeedbackDialog';
import { registerCustomer } from '../../services/authService';
import { useAsyncAction } from '../../utils/useAsyncAction';
import { describeError } from '../../utils/errorMessages';
import { isEmail } from '../../utils/validation';
import { useSafeInsets } from '../../components/safeArea';
import { authStyles as S } from '../../theme/auth';

const empty = { first_name: '', last_name: '', email: '', password: '', confirmation: '', organization_code: '' };

// El alta de empleados la hace el encargado desde Personas (F-02). Este
// registro público es solo para clientes; no se ofrece la opción de empleado
// ni se pide el token de sucursal.
export function RegisterForm({ go }) {
  const [form, setForm] = useState(empty);
  const [feedback, setFeedback] = useState(null);
  const [visible, setVisible] = useState(false);
  const [visibleConfirmation, setVisibleConfirmation] = useState(false);
  const [focused, setFocused] = useState(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const task = useAsyncAction();
  const busy = task.loading;
  const insets = useSafeInsets();

  const update = (key) => (value) => {
    setForm((old) => ({ ...old, [key]: value }));
    if (task.error) task.setError('');
  };
  const submit = async () => {
    if (busy) return;
    if (!form.first_name.trim() || !form.last_name.trim() || !isEmail(form.email)) {
      return task.setError('Completa nombres, apellidos y un correo válido.');
    }
    if (!form.organization_code.trim()) {
      return task.setError('Completa el código de organización que te dio la tienda.');
    }
    if (form.password.length < 8) return task.setError('La contraseña debe tener al menos 8 caracteres.');
    if (form.password !== form.confirmation) return task.setError('Las contraseñas no coinciden.');

    const result = await task.run(() => registerCustomer({
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim().toLowerCase(),
      password: form.password,
      organization_code: form.organization_code.trim(),
    }));

    if (!mounted.current) return;
    if (!result) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Corregir datos', onClose: () => setFeedback(null) });
    }

    setForm(empty);
    setFeedback({
      variant: 'success', title: 'Cuenta creada',
      message: 'Tu cuenta de cliente ya está activa.',
      hint: 'Inicia sesión con tu correo y contraseña para empezar.',
      actionLabel: 'Iniciar sesión',
      onClose: () => { setFeedback(null); go('login'); },
    });
  };

  const input = (key, label, props = {}) => <View style={S.fieldGroup}>
    <Text style={S.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={S.label.color} value={form[key]}
      onChangeText={update(key)} editable={!busy}
      onFocus={() => setFocused(key)} onBlur={() => setFocused(null)}
      style={[S.input, focused === key && S.inputFocused]} {...props} />
  </View>;

  const password = (key, label, shown, toggle, actionLabel) => <View style={S.fieldGroup}>
    <Text style={S.label}>{label}</Text>
    <View style={S.passwordRow}>
      <TextInput accessibilityLabel={label} placeholderTextColor={S.label.color} value={form[key]}
        onChangeText={update(key)} editable={!busy} secureTextEntry={!shown}
        autoCapitalize="none" autoCorrect={false} spellCheck={false}
        autoComplete="new-password" enterKeyHint={key === 'confirmation' ? 'done' : 'next'}
        onFocus={() => setFocused(key)} onBlur={() => setFocused(null)}
        style={[S.input, S.passwordInput, focused === key && S.inputFocused]} />
      <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} disabled={busy}
        onPress={toggle} style={({ pressed }) => [S.visibility, busy && S.disabled, pressed && S.pressed]}>
        <Text style={S.visibilityText}>{shown ? 'Ocultar' : 'Ver'}</Text>
      </Pressable>
    </View>
  </View>;

  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="none"
      contentContainerStyle={[S.content, { paddingBottom: S.content.paddingBottom + insets.bottom }]}>
      <View style={S.header}>
        <Image source={loginLogo} accessibilityLabel="SelfIQ" resizeMode="contain" style={S.logo} />
      </View>
      <View style={S.intro}>
        <Text accessibilityRole="header" style={S.titleCompact}>Crear cuenta de cliente</Text>
        <Text style={S.subtitle}>Regístrate con el código que te dio la tienda para consultar disponibilidad y guías.</Text>
      </View>
      <View style={S.card}>
        <Text style={S.sectionLabel}>Tus datos</Text>
        {input('first_name', 'Nombres', { placeholder: 'Tu nombre', autoComplete: 'given-name', autoCapitalize: 'words', autoCorrect: true, enterKeyHint: 'next' })}
        {input('last_name', 'Apellidos', { placeholder: 'Tus apellidos', autoComplete: 'family-name', autoCapitalize: 'words', autoCorrect: true, enterKeyHint: 'next' })}
        {input('email', 'Correo', { placeholder: 'tu@correo.com', keyboardType: 'email-address', autoComplete: 'email', autoCapitalize: 'none', autoCorrect: false, spellCheck: false, enterKeyHint: 'next' })}
        <Text style={S.sectionLabel}>Tu acceso</Text>
        {password('password', 'Contraseña', visible, () => setVisible((current) => !current),
          visible ? 'Ocultar contraseña' : 'Mostrar contraseña')}
        {password('confirmation', 'Confirmar contraseña', visibleConfirmation,
          () => setVisibleConfirmation((current) => !current),
          visibleConfirmation ? 'Ocultar confirmación' : 'Mostrar confirmación')}
        <Text style={S.sectionLabel}>Tu tienda</Text>
        {input('organization_code', 'Código de la organización', {
          placeholder: 'Código que te dio la tienda', autoCapitalize: 'characters',
          autoComplete: 'off', autoCorrect: false, enterKeyHint: 'done',
        })}
        {task.error ? <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={S.notice}>
          <Text style={S.noticeText}>{task.error}</Text>
        </View> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Crear cuenta de cliente"
          accessibilityState={{ disabled: busy, busy }} disabled={busy}
          onPress={submit} style={({ pressed }) => [S.primary, busy && S.disabled, pressed && S.pressed]}>
          <Text style={[S.primaryText, busy && S.busyText]}>{busy ? 'Creando cuenta…' : 'Crear cuenta de cliente'}</Text>
        </Pressable>
      </View>
      <View style={S.switchRow}>
        <Text style={S.switchText}>¿Ya tienes cuenta?</Text>
        <Pressable accessibilityRole="link" accessibilityLabel="Iniciar sesión" disabled={busy}
          onPress={() => { if (!busy) go('login'); }}
          style={({ pressed }) => [S.link, busy && S.disabled, pressed && S.pressed]}>
          <Text style={S.linkText}>Iniciar sesión</Text>
        </Pressable>
      </View>
    </ScrollView>
    <FeedbackDialog visible={Boolean(feedback)} variant={feedback?.variant} title={feedback?.title}
      message={feedback?.message} code={feedback?.code} hint={feedback?.hint}
      actionLabel={feedback?.actionLabel} onClose={feedback?.onClose} />
  </View>;
}

export default function RegisterScreen({ go }) {
  return <RegisterForm go={go} />;
}
