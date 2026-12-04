import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import BranchSwitcher from '../../components/BranchSwitcher';
import { AccountIcon } from '../../components/account';
import { useSafeInsets } from '../../components/safeArea';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { acknowledgeAlert, listAlertLocations, listAlerts } from '../../services/alertsService';
import { AlertButton, AlertChoices, AlertDisclosure, AlertsFilterPanel } from './LiveAlertsUI';
import { liveAlertStyles as S } from '../../theme/liveAlerts';
import { alertDescription, checksIncomplete, formatAlertDate, prioritizeAlerts, severityLabels, statusLabels, typeLabels } from './liveAlertsModel';
import { pollAlerts } from './alertsPolling';
import { canManage } from '../../utils/validation';

export { typeLabels };

export default function LiveAlertsScreen({ go }) {
  const { branchId } = useDevices();
  const { accessToken, user } = useAuth();
  // Identidad de sesión y sucursal: nunca reutilizar filas de otra selección.
  return <ConnectedAlerts key={`${user?.id || ''}:${branchId}:${accessToken || ''}`}
    branchId={branchId} accessToken={accessToken} go={go} canEditLocations={canManage(user)} />;
}

export function ConnectedAlerts({ branchId, accessToken, go, canEditLocations }) {
  const [filters, setFilters] = useState({ status: 'active', alert_type: '', offset: 0 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [locationsVisible, setLocationsVisible] = useState(false);
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [checksVisible, setChecksVisible] = useState(false);
  const [notice, setNotice] = useState(null);
  const generation = useRef(0);
  const alive = useRef(true);
  const mutation = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const own = ++generation.current;
    if (!branchId || !accessToken) return;
    return pollAlerts({
      load: async () => {
        const [alerts, locations] = await Promise.all([
          listAlerts(accessToken, branchId, filters), listAlertLocations(accessToken, branchId),
        ]);
        return { ...alerts, locations };
      },
      onData: data => {
        if (own === generation.current) { setResult(data); setError(''); }
      },
      onError: failure => {
        if (own === generation.current) {
          setResult(null); setError(failure.status === 403 ? 'No tienes acceso a las alertas de esta tienda.' : 'No pudimos actualizar las alertas. Intenta de nuevo.');
        }
      },
      onBusy: value => { if (own === generation.current) setBusy(value); },
    });
  }, [accessToken, branchId, filters, attempt]);

  function change(value) {
    ++generation.current;
    setResult(null);
    setError('');
    setNotice(null);
    setFilters(previous => ({ ...previous, ...value, offset: value.offset ?? 0 }));
  }
  async function acknowledge(id) {
    if (mutation.current) return;
    mutation.current = true;
    const own = generation.current;
    setBusy(true);
    setNotice(null);
    try {
      await acknowledgeAlert(accessToken, branchId, id);
      if (alive.current && own === generation.current) {
        setNotice({ message: 'Alerta marcada como vista.' });
        setAttempt(value => value + 1);
      }
    } catch {
      if (alive.current && own === generation.current) setNotice({ error: true, message: 'No pudimos marcar esta alerta. Intenta de nuevo.' });
    } finally {
      mutation.current = false;
      if (alive.current && own === generation.current) setBusy(false);
    }
  }
  return <LiveAlertsView go={go} branchId={branchId} filters={filters} result={result}
    error={error} busy={busy} onChange={change} onAcknowledge={acknowledge}
    locationsVisible={locationsVisible} onLocations={() => setLocationsVisible(value => !value)}
    filtersVisible={filtersVisible} onFilters={() => setFiltersVisible(value => !value)}
    checksVisible={checksVisible} onChecks={() => setChecksVisible(value => !value)}
    notice={notice}
    canEditLocations={canEditLocations}
    onRefresh={() => setAttempt(value => value + 1)} />;
}

export function LiveAlertsView({ go, branchId, filters, result, error, busy,
  onChange, onRefresh, onAcknowledge, locationsVisible, onLocations, canEditLocations,
  filtersVisible, onFilters, checksVisible, onChecks, notice }) {
  const insets = useSafeInsets();
  const items = prioritizeAlerts(result?.items);
  const filtered = ['alert_type', 'severity', 'since', 'until', 'node_id', 'product_id'].some(key => filters[key]);
  return <KeyboardAvoidingView style={S.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Text accessibilityRole="header" style={S.title}>Alertas</Text>
        <BranchSwitcher appearance="home" />
      </View>
      {!branchId ? <View style={S.card}>
        <Text style={S.heading}>Selecciona una sucursal</Text>
        <Text style={S.muted}>Elige una tienda arriba para ver sus alertas.</Text>
      </View> : <>
        <AlertChoices label="Ver alertas" value={filters.status} onChange={status => onChange({ status })}
          items={[['active', 'Pendientes'], ['all', 'Historial'], ['resolved', 'Resueltas']]} />
        <View style={S.toolbar}>
          <AlertButton secondary onPress={onFilters}>{filtersVisible ? 'Ocultar filtros' : filtered ? 'Filtros aplicados' : 'Filtrar'}</AlertButton>
          <AlertButton secondary disabled={busy} onPress={onRefresh}>Actualizar</AlertButton>
        </View>
        {filtersVisible ? <AlertsFilterPanel key={JSON.stringify(filters)} filters={filters}
          onApply={onChange} onClear={() => onChange({ alert_type: '', severity: '', since: '', until: '', node_id: '', product_id: '', offset: 0 })} /> : null}
        {error ? <View accessibilityRole="alert" style={[S.card, S.warning]}>
          <Text style={S.heading}>No pudimos actualizar las alertas</Text>
          <Text style={S.muted}>{error === 'No tienes acceso a las alertas de esta tienda.'
            ? error : 'Intenta de nuevo. Si continúa, consulta con la persona encargada.'}</Text>
        </View> : null}
        {!result && !error ? <View style={[S.card, S.soft]}><Text style={S.muted}>Cargando alertas…</Text></View> : null}
        {notice ? <View accessibilityLiveRegion="polite" accessibilityRole={notice.error ? 'alert' : undefined}
          style={[S.card, notice.error ? S.warning : S.soft]}><Text style={S.text}>{notice.message}</Text></View> : null}
        {result ? <>
          {checksIncomplete(result) ? <View style={[S.card, S.warning]}>
            <Text style={S.heading}>Revisión incompleta</Text>
            <Text style={S.muted}>Algunas situaciones todavía no se están comprobando. Una lista vacía no confirma que todo esté bien.</Text>
          </View> : null}
          {items.length ? <>
            <Text style={S.muted}>{items.length} {items.length === 1 ? 'alerta en esta página' : 'alertas en esta página'}</Text>
            {items.map(alert => <LiveAlertCard key={alert.id} alert={alert} busy={busy} onAcknowledge={onAcknowledge} />)}
            {items.some(alert => alert.status === 'open') ? <Text style={S.muted}>Marcar como vista no resuelve el problema.</Text> : null}
          </> : <View style={S.card}>
            <Text style={S.heading}>Sin alertas para esta selección</Text>
            <Text style={S.muted}>No se recibieron alertas que coincidan. Puedes cambiar los filtros o actualizar.</Text>
          </View>}
          {(filters.offset > 0 || result.has_more) ? <View style={S.toolbar}>
            <AlertButton secondary disabled={busy || !filters.offset} onPress={() => onChange({ offset: Math.max(0, filters.offset - 50) })}>Página anterior</AlertButton>
            <AlertButton secondary disabled={busy || !result.has_more} onPress={() => onChange({ offset: (filters.offset || 0) + 50 })}>Página siguiente</AlertButton>
          </View> : null}
          <View style={S.card}>
            <AlertDisclosure label="Estado de las revisiones" open={checksVisible} onPress={onChecks} />
            {checksVisible ? <LiveAlertChecks result={result} /> : null}
            <AlertDisclosure label="Estantes y luces" open={locationsVisible} onPress={onLocations} />
            {locationsVisible ? <>
              {(result.locations || []).map(shelf => <View key={shelf.id} style={S.detail}>
                <Text style={S.heading}>{shelf.name}</Text>
                <Text style={S.muted}>{shelf.location || 'Sin ubicación registrada'}</Text>
                {(shelf.lights || []).map(light => <Text key={`${light.node_id}:${light.channel}`} style={S.text}>
                  {light.node_name ? `${light.node_name} · ` : ''}{light.name || 'Luz sin nombre'}
                </Text>)}
                {!shelf.lights?.length ? <Text style={S.muted}>Sin luz asociada</Text> : null}
              </View>)}
              {!result.locations?.length ? <Text style={S.muted}>Sin estantes configurados</Text> : null}
              {canEditLocations ? <AlertButton secondary onPress={() => go?.('registered-devices')}>Configurar equipos</AlertButton> : null}
            </> : null}
          </View>
        </> : null}
      </>}
    </ScrollView>
    <BottomNav go={go} active="alerts" appearance="soft" />
  </KeyboardAvoidingView>;
}

export function LiveAlertCard({ alert, busy, onAcknowledge }) {
  const detected = formatAlertDate(alert.triggered_at);
  const resolved = formatAlertDate(alert.resolved_at);
  const occupancy = alert.metadata?.occupancy_pct;
  return <View style={S.card}>
    <View style={S.badgeRow}>
      <AccountIcon name="bell" danger={alert.severity === 'critical'} />
      <View style={[S.badge, alert.severity === 'critical' ? S.danger : alert.severity === 'warning' ? S.warning : null]}>
        <Text style={[S.badgeText, alert.severity === 'critical' ? S.criticalText : alert.severity === 'warning' ? S.warningText : null]}>
          {severityLabels[alert.severity] || 'Aviso'}
        </Text>
      </View>
      <Text style={S.muted}>{statusLabels[alert.status] || 'Estado sin confirmar'}</Text>
    </View>
    <Text accessibilityRole="header" style={S.heading}>{typeLabels[alert.alert_type] || 'Alerta de la tienda'}</Text>
    <Text style={S.text}>{alertDescription(alert)}</Text>
    {alert.metadata?.node_name ? <Text style={S.muted}>Equipo: {alert.metadata.node_name}</Text> : null}
    {alert.metadata?.product_name ? <Text style={S.muted}>Producto: {alert.metadata.product_name}</Text> : null}
    {alert.metadata?.shelf_name ? <Text style={S.muted}>Estante: {alert.metadata.shelf_name}</Text> : null}
    {typeof occupancy === 'number' && Number.isFinite(occupancy) && occupancy >= 0 && occupancy <= 100
      ? <Text style={S.muted}>Espacio ocupado al detectar la alerta: {occupancy} %</Text> : null}
    {detected ? <Text style={S.muted}>Detectada: {detected}</Text> : null}
    {resolved ? <Text style={S.muted}>Resuelta: {resolved}</Text> : null}
    {alert.status === 'open' ? <AlertButton disabled={busy} onPress={() => onAcknowledge(alert.id)}>Marcar como vista</AlertButton> : null}
  </View>;
}

export function LiveAlertChecks({ result }) {
  return <View style={S.filterGroup}>
    {[['Conexión de equipos', result.monitor], ['Estado de repisas', result.visual_monitor]].map(([label, monitor]) => {
      const date = formatAlertDate(monitor?.last_success_at);
      return <View key={label} style={S.detail}>
        <Text style={S.sectionLabel}>{label}</Text>
        <Text style={S.muted}>{monitor?.error ? 'No se pudo completar la revisión.' : date ? `Última revisión: ${date}` : 'Sin comprobación reciente.'}</Text>
      </View>;
    })}
    {Object.entries(result.sources || {}).map(([source, state]) => <View key={source} style={S.detail}>
      <Text style={S.sectionLabel}>{typeLabels[source] || 'Otra revisión'}</Text>
      <Text style={S.muted}>{['signed_heartbeat_monitor', 'roi_state_monitor'].includes(state) ? 'Revisión configurada' : state === 'not_connected' ? 'Sin activar' : 'Sin información'}</Text>
    </View>)}
  </View>;
}
