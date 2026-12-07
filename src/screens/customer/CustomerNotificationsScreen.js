import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AccountPage, AccountSection } from '../../components/account';
import { AccountAction, AccountFeedback, AccountLoading } from '../../components/accountOptions';
import { ClientBottomNav } from '../../components/layout';
import { useAuth } from '../../context/AuthContext';
import { useCustomerInbox } from '../../context/CustomerInboxContext';
import { getNotifications, markNotificationRead } from '../../services/notificationService';
import { notificationConditions, notificationDate, promotionStateLabels } from '../../utils/customerNotificationModel';
import { ProductsPager } from '../devices/ProductsUI';
import { accountStyles as S } from '../../theme/account';

export default function CustomerNotificationsScreen(props) {
  const { accessToken, user } = useAuth();
  return <CustomerNotificationsWorkspace key={`${user?.id}:${accessToken}`} {...props} accessToken={accessToken} />;
}

export function CustomerNotificationsWorkspace({ go, back, params, accessToken }) {
  const inbox = useCustomerInbox();
  const [page, setPage] = useState(params?.page || 1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [readError, setReadError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false), mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true); setLoadError(false);
      try {
        const data = await getNotifications(accessToken, { page, pageSize: 5 });
        if (!active) return;
        if (page > data.total_pages) setPage(data.total_pages);
        else setResult(data);
      } catch { if (active) setLoadError(true); }
      finally { if (active) setLoading(false); }
    });
    return () => { active = false; };
  }, [accessToken, page, attempt, inbox.revision]);

  async function open(item) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setReadError('');
    try {
      await markNotificationRead(accessToken, item.id);
      if (!mounted.current) return;
      inbox.refresh();
      go('search', { branchId: item.branch_id, productId: item.product_id }, { page });
    } catch {
      if (mounted.current) setReadError('No pudimos confirmar la lectura del aviso. Intenta de nuevo.');
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const current = result?.page === page ? result : null;
  function refresh() {
    if (lock.current) return;
    setAttempt(value => value + 1);
    inbox.refresh();
  }
  return <AccountPage title="Mis avisos" back backLabel="Inicio" nav={ClientBottomNav} active="home" backRoute="home"
    busy={busy} go={route => { if (!lock.current) go(route); }} onBack={() => { if (!lock.current) back(); }}>
    <Text style={S.detail}>Promociones de tus productos favoritos, de las tiendas que elegiste.</Text>
    <AccountAction secondary disabled={busy || loading} onPress={refresh}>Actualizar avisos</AccountAction>
    {readError ? <AccountFeedback error message={readError} /> : null}
    {loadError || inbox.error ? <AccountFeedback error message="No pudimos actualizar tus avisos. Revisa tu conexión e intenta de nuevo." /> : null}
    {loading ? <AccountLoading label="Consultando avisos…" /> : null}
    {!loading && loadError ? <AccountAction secondary disabled={busy} onPress={refresh}>Reintentar avisos</AccountAction> : null}
    {!loading && !loadError && current?.total === 0 ? <AccountFeedback message="Aún no tienes avisos" /> : null}
    {current?.items.map(item => <AccountSection key={`notice:${item.id}`} title={item.branch_name}>
      <Pressable accessibilityRole="button"
        accessibilityLabel={`${item.product_name}, ${item.status === 'unread' ? 'Sin leer' : 'Leído'}. Ver producto`}
        accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => open(item)}
        style={({ pressed }) => [S.row, busy && S.disabled, pressed && S.pressed]}>
        <View style={S.rowBody}>
          <Text style={S.rowLabel}>{item.product_name}</Text>
          <Text style={S.detail}>{item.status === 'unread' ? 'Sin leer' : 'Leído'} · {promotionStateLabels[item.promotion_state]}</Text>
          <Text style={S.detail}>{item.kind_label}</Text>
          <Text style={S.rowLabel}>{item.message}</Text>
          {notificationConditions(item.conditions) ? <Text style={S.detail}>{notificationConditions(item.conditions)}</Text> : null}
          <Text style={S.detail}>Recibido: {notificationDate(item.delivered_at, item.timezone)}</Text>
          <Text style={S.detail}>Vigencia: {notificationDate(item.starts_at, item.timezone)} – {notificationDate(item.ends_at, item.timezone)}</Text>
          <Text style={S.detail}>Hora: {item.timezone || 'UTC (zona de tienda sin informar)'}</Text>
          <Text style={S.detail}>Condiciones del aviso recibido. Consulta condiciones en tienda; no aplica descuentos automáticos en caja.</Text>
          <Text style={S.backText}>Ver producto</Text>
        </View>
      </Pressable>
    </AccountSection>)}
    {!loading && !loadError && current && !busy ? <ProductsPager page={page} totalPages={current.total_pages}
      onPrevious={() => setPage(value => Math.max(1, value - 1))}
      onNext={() => setPage(value => Math.min(current.total_pages, value + 1))} /> : null}
    <AccountAction secondary disabled={busy} onPress={() => go('profile-notifications', null, { page })}>Preferencias de avisos</AccountAction>
  </AccountPage>;
}
