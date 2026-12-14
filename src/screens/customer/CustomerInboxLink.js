import { View } from 'react-native';
import { AccountRow } from '../../components/account';
import { useCustomerInbox } from '../../context/CustomerInboxContext';
import { accountStyles as S } from '../../theme/account';

export default function CustomerInboxLink({ onPress }) {
  const inbox = useCustomerInbox();
  const detail = inbox.error ? 'No pudimos actualizar tus avisos'
    : inbox.loading ? 'Consultando avisos…'
      : inbox.unreadCount === null ? ''
        : inbox.unreadCount > 0 ? `${inbox.unreadCount} sin leer` : 'No tienes avisos sin leer';
  return <View style={S.group}>
    <AccountRow label="Mis avisos" icon="bell" detail={detail} onPress={onPress} last />
  </View>;
}
