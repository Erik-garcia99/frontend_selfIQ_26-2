import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AccountPage, AccountIdentity, AccountSection, AccountRow, AccountIcon, LogoutConfirm } from '../../components/account';
import { ClientBottomNav } from '../../components/layout';
import { useAuth } from '../../context/AuthContext';
import { ProfileForm } from '../settings/ProfileSettingsScreen';
import { PasswordForm } from '../settings/SecuritySettingsScreen';
import { accountStyles as S } from '../../theme/account';
import { APP_NAME, APP_VERSION } from '../../config/appInfo';

// Misma composición y formularios que el personal; solo cambia el adaptador de
// navegación y las capacidades que ya tenía el cliente.
const clientPage = { nav: ClientBottomNav, active: 'profile', backRoute: 'profile' };

export default function CustomerProfileScreen({ go }) {
  const { user } = useAuth();
  return <AccountPage {...clientPage} title="Mi cuenta" go={go}>
    <AccountIdentity user={user} />
    <AccountSection title="Tu cuenta">
      <AccountRow label="Datos personales" icon="person" onPress={() => go('profile-details')} />
      <AccountRow label="Seguridad y contraseña" icon="lock" onPress={() => go('profile-security')} />
      <AccountRow label="Privacidad" icon="lock" onPress={() => go('profile-privacy')} last />
    </AccountSection>
    <Pressable accessibilityRole="button" accessibilityLabel="Cerrar sesión" onPress={() => go('profile-logout')}
      style={({ pressed }) => [S.logout, pressed && S.pressed]}>
      <AccountIcon name="logout" danger /><Text style={[S.rowLabel, S.dangerText]}>Cerrar sesión</Text>
    </Pressable>
    <Text style={S.version}>{APP_NAME} · v{APP_VERSION}</Text>
  </AccountPage>;
}

export function CustomerDetailsScreen({ go, back }) {
  const { user, accessToken, refreshUser } = useAuth();
  return <ProfileForm key={user?.id || 'customer-profile'} user={user} accessToken={accessToken}
    refreshUser={refreshUser} go={go} editEmail={false} pageProps={{ ...clientPage, onBack: back }} />;
}

export function CustomerSecurityScreen({ go, back }) {
  const { user, accessToken } = useAuth();
  return <PasswordForm key={user?.id || 'customer-password'} accessToken={accessToken}
    go={go} pageProps={{ ...clientPage, onBack: back }} />;
}

export function CustomerPrivacyScreen({ go, back }) {
  return <AccountPage {...clientPage} title="Privacidad" go={go} back onBack={back}>
    <View style={S.formGroup}>
      <Text style={S.detail}>
        Finalidad: gestionar tu cuenta y mostrar tus compras. Datos mínimos: nombre, correo y teléfono opcional.
        Retención: mientras tu cuenta esté activa. Para solicitar la eliminación o anonimización de tus datos,
        contacta al personal de la tienda.
      </Text>
    </View>
  </AccountPage>;
}

export function CustomerLogoutScreen({ go, back }) {
  const { signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const confirm = () => {
    if (busy) return;
    setBusy(true);
    signOut();
  };
  return <AccountPage {...clientPage} title="Cerrar sesión" go={go} back busy={busy} onBack={back}>
    <LogoutConfirm busy={busy} onConfirm={confirm} onCancel={() => { if (!busy) back(); }} />
  </AccountPage>;
}
