import { Pressable, Text } from 'react-native';
import { AccountPage, AccountIdentity, AccountSection, AccountRow, AccountIcon } from '../../components/account';
import { useAuth } from '../../context/AuthContext';
import { APP_NAME, APP_VERSION } from '../../config/appInfo';
import { accountStyles as S } from '../../theme/account';

export default function SettingsScreen({ go }) {
  const { user } = useAuth();
  return <AccountPage title="Mi cuenta" go={go}>
    <AccountIdentity user={user} />
    <AccountSection title="Tu cuenta">
      <AccountRow label="Datos personales" icon="person" onPress={() => go('settings-profile')} />
      <AccountRow label="Notificaciones" icon="bell" onPress={() => go('settings-notifications')} />
      <AccountRow label="Seguridad y contraseña" icon="lock" onPress={() => go('settings-security')} last />
    </AccountSection>
    <Pressable accessibilityRole="button" onPress={() => go('settings-logout')} style={({ pressed }) => [S.logout, pressed && S.pressed]}>
      <AccountIcon name="logout" danger /><Text style={[S.rowLabel, S.dangerText]}>Cerrar sesión</Text>
    </Pressable>
    <Text style={S.version}>{APP_NAME} · v{APP_VERSION}</Text>
  </AccountPage>;
}
