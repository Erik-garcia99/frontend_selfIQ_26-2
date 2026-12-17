import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { authStyles as S } from '../../theme/auth';
import { loginLogo } from '../../theme/assets';
import { useSafeInsets } from '../../components/safeArea';

// Funcionamiento original conservado: no hay envío de correo porque el backend
// no tiene endpoint de recuperación.
export default function RecoveryScreen({ go }) {
  const insets = useSafeInsets();
  return <View style={S.page}>
    <ScrollView style={S.scroll} contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Image source={loginLogo} style={S.logo} resizeMode="contain" accessibilityLabel="SelfIQ" />
      </View>
      <View style={S.intro}>
        <Text accessibilityRole="header" style={S.title}>Recupera tu acceso</Text>
        <Text style={S.subtitle}>Contacta al administrador de tu sucursal para recuperar el acceso.</Text>
      </View>
      <View style={S.card}>
        <Text style={S.subtitle}>El envío de enlaces de recuperación todavía no está disponible. Tu administrador puede restablecer tu contraseña desde el panel de administración.</Text>
        <Pressable accessibilityRole="button" onPress={() => go('login')}
          style={({ pressed }) => [S.primary, pressed && S.pressed]}>
          <Text style={S.primaryText}>Volver a iniciar sesión</Text>
        </Pressable>
      </View>
    </ScrollView>
  </View>;
}
