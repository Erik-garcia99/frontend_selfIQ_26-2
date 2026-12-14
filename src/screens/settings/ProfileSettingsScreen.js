import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { AccountPage, AccountField, AccountSave } from '../../components/account';
import { useAuth } from '../../context/AuthContext';
import { updateProfile } from '../../services/settingsService';
import { useAsyncAction } from '../../utils/useAsyncAction';
import { profilePayload, profileSaveError, profileValues, validateProfile } from '../../utils/profileForm';
import { accountStyles as S } from '../../theme/account';

export default function ProfileSettingsScreen({ go }) {
  const { user, accessToken, refreshUser } = useAuth();
  return <ProfileForm key={user?.id || 'profile'} user={user} accessToken={accessToken} refreshUser={refreshUser} go={go} />;
}

export function ProfileForm({ user, accessToken, refreshUser, go, pageProps = {}, editEmail = true }) {
  const [form, setForm] = useState(() => profileValues(user));
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [pending, setPending] = useState(false);
  const task = useAsyncAction();
  const saving = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const update = key => value => {
    if (saving.current || (key === 'email' && !editEmail)) return;
    setForm(old => ({ ...old, [key]: value }));
    setErrors(old => ({ ...old, [key]: '' }));
    setFeedback(null);
  };

  const submit = async () => {
    if (saving.current) return;
    const nextErrors = validateProfile(form);
    setErrors(nextErrors);
    setFeedback(null);
    if (Object.keys(nextErrors).length) return;
    saving.current = true;
    setPending(true);
    try {
      const payload = profilePayload(form);
      if (!editEmail) delete payload.email;
      const result = await task.run(() => updateProfile(payload, accessToken));
      if (!mounted.current) return;
      if (!result) {
        setFeedback({ error: true, message: profileSaveError(task.getFailure()) });
        return;
      }
      setForm(profileValues(editEmail ? result : { ...user, ...result }));
      // El guardado ya se confirmó; un fallo al releer la cuenta no lo deshace.
      await refreshUser().catch(() => {});
      if (mounted.current) setFeedback({ message: 'Cambios guardados.' });
    } finally {
      saving.current = false;
      if (mounted.current) setPending(false);
    }
  };

  const busy = pending || task.loading;
  return <AccountPage {...pageProps} title="Datos personales" go={route => { if (!saving.current) go(route); }} back busy={busy}
    onBack={pageProps.onBack ? () => { if (!saving.current) pageProps.onBack(); } : undefined}>
    <View style={S.section}>
      <Text accessibilityRole="header" style={S.sectionTitle}>Tu nombre</Text>
      <View style={S.formGroup}>
        <AccountField label="Nombres" value={form.first_name} onChangeText={update('first_name')}
          error={errors.first_name} editable={!busy} autoCapitalize="words" autoComplete="given-name" />
        <AccountField label="Apellidos" value={form.last_name} onChangeText={update('last_name')}
          error={errors.last_name} editable={!busy} autoCapitalize="words" autoComplete="family-name" />
      </View>
    </View>
    <View style={S.section}>
      <Text accessibilityRole="header" style={S.sectionTitle}>Contacto</Text>
      <View style={S.formGroup}>
        <AccountField label="Correo electrónico" value={form.email} onChangeText={editEmail ? update('email') : undefined}
          hint={editEmail ? 'Si lo cambias, úsalo para entrar a tu cuenta.' : undefined} error={errors.email}
          editable={!busy && editEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
        <AccountField label="Teléfono (opcional)" value={form.phone_number} onChangeText={update('phone_number')}
          editable={!busy} keyboardType="phone-pad" autoCapitalize="none" autoComplete="tel" />
      </View>
    </View>
    {feedback ? <View accessibilityRole={feedback.error ? 'alert' : undefined} accessibilityLiveRegion="polite"
      style={[S.feedback, feedback.error && S.feedbackError]}>
      <Text style={[S.feedbackTitle, feedback.error && S.dangerText]}>{feedback.message}</Text>
    </View> : null}
    <AccountSave loading={busy} onPress={submit} />
  </AccountPage>;
}
