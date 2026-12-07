import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { loginLogo } from '../../theme/assets';
import { useAuth } from '../../context/AuthContext';
import { useAsyncAction } from '../../utils/useAsyncAction';
import { isEmail } from '../../utils/validation';
import { useSafeInsets } from '../../components/safeArea';
import { authStyles as S } from '../../theme/auth';

// Funcionamiento original conservado: misma validación, mismo signIn y mismo
// mensaje del backend. Solo cambia la presentación, con tokens aislados.
export function LoginForm({ go }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(null);
  const { signIn } = useAuth();
  const task = useAsyncAction();
  const busy = task.loading;
  const insets = useSafeInsets();

  const clearError = () => { if (task.error) task.setError(''); };
  const submit = () => {
    if (busy) return;
    if (!isEmail(email) || !password) return task.setError('Escribe tu correo y contraseña.');
    return task.run(() => signIn(email.trim().toLowerCase(), password));
  };
  const navigate = (route) => { if (!busy) go(route); };

  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="none"
      contentContainerStyle={[S.content, { paddingBottom: S.content.paddingBottom + insets.bottom }]}>
      <View style={S.header}>
        <Image source={loginLogo} accessibilityLabel="SelfIQ" resizeMode="contain" style={S.logo} />
        <Text style={S.brandNote}>Gestión inteligente para tu operación</Text>
      </View>
      <View style={S.intro}>
        <Text accessibilityRole="header" style={S.title}>Bienvenido</Text>
        <Text style={S.subtitle}>Entra con tu correo y contraseña para ver tu tienda.</Text>
      </View>
      <View style={S.card}>
        <View style={S.fieldGroup}>
          <Text style={S.label}>Correo</Text>
          <TextInput accessibilityLabel="Correo" placeholder="tu@correo.com" placeholderTextColor={S.label.color}
            keyboardType="email-address" autoComplete="username" autoCapitalize="none" autoCorrect={false}
            spellCheck={false} enterKeyHint="next" editable={!busy} value={email}
            onChangeText={(value) => { setEmail(value); clearError(); }}
            onFocus={() => setFocused('email')} onBlur={() => setFocused(null)}
            style={[S.input, focused === 'email' && S.inputFocused]} />
        </View>
        <View style={S.fieldGroup}>
          <Text style={S.label}>Contraseña</Text>
          <View style={S.passwordRow}>
            <TextInput accessibilityLabel="Contraseña" placeholder="Mínimo 8 caracteres" placeholderTextColor={S.label.color}
              secureTextEntry={!visible} autoComplete="current-password" autoCapitalize="none" autoCorrect={false}
              spellCheck={false} enterKeyHint="done" editable={!busy} value={password}
              onChangeText={(value) => { setPassword(value); clearError(); }}
              onFocus={() => setFocused('password')} onBlur={() => setFocused(null)}
              style={[S.input, S.passwordInput, focused === 'password' && S.inputFocused]} />
            <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              disabled={busy} onPress={() => setVisible((current) => !current)}
              style={({ pressed }) => [S.visibility, busy && S.disabled, pressed && S.pressed]}>
              <Text style={S.visibilityText}>{visible ? 'Ocultar' : 'Ver'}</Text>
            </Pressable>
          </View>
        </View>
        <Pressable accessibilityRole="link" accessibilityLabel="¿Olvidaste tu contraseña?" disabled={busy}
          onPress={() => navigate('recovery')}
          style={({ pressed }) => [S.forgot, busy && S.disabled, pressed && S.pressed]}>
          <Text style={S.forgotText}>¿Olvidaste tu contraseña?</Text>
        </Pressable>
        {task.error ? <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={S.notice}>
          <Text style={S.noticeText}>{task.error}</Text>
        </View> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Iniciar sesión"
          accessibilityState={{ disabled: busy, busy }} disabled={busy}
          onPress={submit} style={({ pressed }) => [S.primary, busy && S.disabled, pressed && S.pressed]}>
          <Text style={[S.primaryText, busy && S.busyText]}>{busy ? 'Entrando…' : 'Iniciar sesión'}</Text>
        </Pressable>
      </View>
      <View style={S.switchRow}>
        <Text style={S.switchText}>¿Aún no tienes cuenta?</Text>
        <Pressable accessibilityRole="link" accessibilityLabel="Registrarse" disabled={busy}
          onPress={() => navigate('register')}
          style={({ pressed }) => [S.link, busy && S.disabled, pressed && S.pressed]}>
          <Text style={S.linkText}>Registrarse</Text>
        </Pressable>
      </View>
    </ScrollView>
  </View>;
}

export default function LoginScreen({ go }) {
  return <LoginForm go={go} />;
}
