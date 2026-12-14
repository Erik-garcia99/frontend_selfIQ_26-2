import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { AccountPage, AccountSection } from '../../components/account';
import { AccountAction, AccountFeedback, AccountLoading, AccountToggle } from '../../components/accountOptions';
import { useAuth } from '../../context/AuthContext';
import { getNotificationPreferences, saveNotificationPreferences } from '../../services/settingsService';
import { useAsyncAction } from '../../utils/useAsyncAction';
import { accountActionError, notificationLabels, preferencesChanged, validPreferences } from '../../utils/accountOptions';
import { accountStyles as S } from '../../theme/account';

export default function NotificationsSettingsScreen({ go }) {
  const { user, accessToken } = useAuth();
  return <NotificationsForm key={user?.id || 'preferences'} accessToken={accessToken} go={go} />;
}

export function NotificationsForm({ go, accessToken }) {
  const [prefs, setPrefs] = useState(null);
  const [saved, setSaved] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const task = useAsyncAction();
  const saving = useRef(false);
  const mounted = useRef(false);
  const token = useRef(accessToken);
  useEffect(() => { token.current = accessToken; }, [accessToken]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let active = true;
    getNotificationPreferences(token.current).then(data => {
      if (!validPreferences(data)) throw new Error('invalid_preferences');
      if (active) { setPrefs(data); setSaved(data); }
    }).catch(failure => {
      if (active) setLoadError(accountActionError(failure, 'No pudimos cargar tus preferencias. Intenta de nuevo.'));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  function retry() {
    if (saving.current) return;
    setLoading(true); setLoadError(''); setAttempt(value => value + 1);
  }
  function toggle(key, value) {
    if (saving.current || loading || !validPreferences(prefs)) return;
    setPrefs(previous => ({ ...previous, [key]: value })); setFeedback(null);
  }
  async function save() {
    if (saving.current || loading || !preferencesChanged(prefs, saved)) return;
    saving.current = true; setFeedback(null);
    try {
      const result = await task.run(() => saveNotificationPreferences(prefs, token.current));
      if (!mounted.current) return;
      if (!validPreferences(result)) {
        setFeedback({ error: true, message: accountActionError(task.getFailure(), 'No pudimos confirmar los cambios. Tus preferencias siguen aquí para reintentar.') });
        return;
      }
      setPrefs(result); setSaved(result);
      setFeedback({ message: 'Preferencias guardadas.' });
    } finally { saving.current = false; }
  }
  const busy = task.loading;
  return <AccountPage title="Notificaciones" go={route => { if (!saving.current) go(route); }} back busy={busy}>
    <Text style={S.detail}>Elige tus avisos. Se guardan en tu cuenta.</Text>
    {loading ? <AccountLoading label="Cargando preferencias…" />
      : loadError ? <>
        <AccountFeedback message={loadError} error />
        <AccountAction secondary onPress={retry}>Reintentar</AccountAction>
      </> : validPreferences(prefs) ? <>
        <AccountSection title="Avisos de tu tienda">
          {notificationLabels.map(([key, label], index) => <AccountToggle key={key} label={label}
            value={prefs[key]} disabled={busy} last={index === notificationLabels.length - 1}
            onChange={value => toggle(key, value)} />)}
        </AccountSection>
        <AccountSection title="Sonido">
          <AccountToggle label="Sonido de los avisos" value={prefs.sound} disabled={busy} last onChange={value => toggle('sound', value)} />
        </AccountSection>
        <AccountFeedback message={feedback?.message} error={feedback?.error} />
        <AccountAction loading={busy} disabled={!preferencesChanged(prefs, saved)} onPress={save}>Guardar preferencias</AccountAction>
      </> : null}
  </AccountPage>;
}
