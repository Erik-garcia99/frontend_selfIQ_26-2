import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { AccountPage, AccountField } from '../../components/account';
import { AccountAction, AccountFeedback, AccountHelp } from '../../components/accountOptions';
import { useAuth } from '../../context/AuthContext';
import { changePassword } from '../../services/settingsService';
import { useAsyncAction } from '../../utils/useAsyncAction';
import { accountActionError, passwordErrors } from '../../utils/accountOptions';
import { accountStyles as S } from '../../theme/account';

const empty = { current: '', next: '', confirmation: '' };

export default function SecuritySettingsScreen({ go }) {
  const { user, accessToken } = useAuth();
  return <PasswordForm key={user?.id || 'password'} go={go} accessToken={accessToken} />;
}

export function PasswordForm({ go, accessToken, pageProps = {} }) {
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [help, setHelp] = useState(false);
  const task = useAsyncAction();
  const saving = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  function update(key, value) {
    if (saving.current) return;
    setForm(previous => ({ ...previous, [key]: value }));
    setErrors(previous => ({ ...previous, [key]: '', ...(key === 'next' ? { confirmation: '' } : {}) }));
    setFeedback(null);
  }
  async function submit() {
    if (saving.current) return;
    const nextErrors = passwordErrors(form);
    setErrors(nextErrors); setFeedback(null);
    if (Object.keys(nextErrors).length) return;
    saving.current = true;
    try {
      const result = await task.run(() => changePassword(form.current, form.next, accessToken));
      if (!mounted.current) return;
      if (typeof result?.message !== 'string' || !result.message.trim()) {
        const failure = task.getFailure();
        if (failure?.status === 400) setErrors({ current: 'Revisa tu contraseña actual e inténtalo de nuevo.' });
        else setFeedback({ error: true, message: accountActionError(failure,
          'No pudimos confirmar el cambio de contraseña. Revisa la conexión antes de volver a intentarlo.') });
        return;
      }
      setForm(empty); setErrors({});
      setFeedback({ message: 'Contraseña actualizada. Úsala la próxima vez que inicies sesión.' });
    } finally { saving.current = false; }
  }
  const busy = task.loading;
  return <AccountPage {...pageProps} title="Seguridad y contraseña" go={route => { if (!saving.current) go(route); }} back busy={busy}
    onBack={pageProps.onBack ? () => { if (!saving.current) pageProps.onBack(); } : undefined}>
    <View style={S.section}>
      <Text accessibilityRole="header" style={S.sectionTitle}>Cambiar contraseña</Text>
      <View style={S.formGroup}>
        <AccountField label="Contraseña actual" secureTextEntry autoCapitalize="none" autoCorrect={false}
          autoComplete="current-password" value={form.current} error={errors.current}
          onChangeText={value => update('current', value)} editable={!busy} />
        <AccountField label="Nueva contraseña" hint="Al menos 8 caracteres y distinta de la actual."
          secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password"
          value={form.next} error={errors.next} onChangeText={value => update('next', value)} editable={!busy} />
        <AccountField label="Confirmar nueva contraseña" secureTextEntry autoCapitalize="none" autoCorrect={false}
          autoComplete="new-password" value={form.confirmation} error={errors.confirmation}
          onChangeText={value => update('confirmation', value)} editable={!busy} />
      </View>
    </View>
    <AccountFeedback message={feedback?.message} error={feedback?.error} />
    <AccountAction loading={busy} onPress={submit}>Actualizar contraseña</AccountAction>
    <View style={S.section}>
      <AccountHelp label="¿Olvidaste tu contraseña?" open={help} disabled={busy} onPress={() => setHelp(value => !value)} />
      {help ? <AccountFeedback message="Pide a un administrador que restablezca tu contraseña. La recuperación por correo no está disponible." /> : null}
    </View>
  </AccountPage>;
}
