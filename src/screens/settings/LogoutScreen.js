import { useState } from 'react';
import { AccountPage, LogoutConfirm } from '../../components/account';
import { useAuth } from '../../context/AuthContext';

export default function LogoutScreen({ go }) {
  const { signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const confirm = () => {
    if (busy) return;
    setBusy(true);
    signOut();
  };
  return <AccountPage title="Cerrar sesión" go={go} back busy={busy} onBack={() => go('settings')}>
    <LogoutConfirm busy={busy} onConfirm={confirm} onCancel={() => { if (!busy) go('settings'); }} />
  </AccountPage>;
}
