import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Text } from 'react-native';
import { AccountPage, AccountSection } from '../../components/account';
import { AccountAction, AccountFeedback, AccountLoading, AccountToggle } from '../../components/accountOptions';
import BranchSelector from '../../components/BranchSelector';
import { ClientBottomNav } from '../../components/layout';
import { useAuth } from '../../context/AuthContext';
import { useCustomerBranches } from '../../utils/useCustomerBranches';
import { getPromotionPreference, savePromotionPreference, validPromotionPreference } from '../../services/promotionPreferenceService';
import { accountStyles as S } from '../../theme/account';

export default function CustomerPromotionPreferencesScreen(props) {
  const { user, accessToken } = useAuth();
  return <PromotionPreferencesWorkspace key={`${user?.id}:${accessToken}`} {...props} accessToken={accessToken} />;
}

export function PromotionPreferencesWorkspace({ go, back, params, accessToken }) {
  const branchState = useCustomerBranches(accessToken, params?.branchId);
  const { branchId, branches, loadingBranches, branchError, reloadBranches } = branchState;
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false), saving = useRef(false);
  const markDirty = useCallback(value => { dirty.current = value; }, []);
  const markBusy = useCallback(value => { saving.current = value; setBusy(value); }, []);

  function guard(proceed) {
    if (saving.current) return;
    if (!dirty.current) { proceed(); return; }
    Alert.alert('¿Salir sin guardar?', 'Los cambios de esta tienda no se han guardado.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Salir sin guardar', onPress: () => {
        if (saving.current) return;
        dirty.current = false; proceed();
      } },
    ]);
  }

  function selectBranch(id) {
    if (saving.current) return false;
    if (id === branchId) return true;
    if (!dirty.current) return branchState.selectBranch(id);
    guard(() => branchState.selectBranch(id));
    // El selector se remonta al cambiar de sucursal y cierra su lista.
    return false;
  }

  return <AccountPage title="Preferencias de avisos" nav={ClientBottomNav} active="profile"
    back backRoute="profile" busy={busy} go={route => guard(() => go(route))}
    onBack={() => guard(() => back ? back() : go('profile'))}>
    <Text style={S.detail}>Elige de qué tiendas quieres recibir promociones de tus favoritos. Guardar un producto no activa estos avisos.</Text>
    <BranchSelector key={`selector:${branchId || 'branches'}`} {...branchState} appearance="home" disabled={busy} selectBranch={selectBranch} />
    {loadingBranches ? <AccountLoading label="Consultando tiendas…" /> : null}
    {branchError ? <>
      <AccountFeedback error message="No pudimos consultar las tiendas." />
      <AccountAction secondary disabled={busy} onPress={reloadBranches}>Reintentar tiendas</AccountAction>
    </> : null}
    {!loadingBranches && !branchError && !branches.length ? <AccountFeedback message="No hay tiendas disponibles." /> : null}
    {branchId ? <BranchPromotionPreference key={`preference:${branchId}`} branchId={branchId} accessToken={accessToken}
      disabled={loadingBranches || !!branchError} onDirty={markDirty} onBusy={markBusy} /> : null}
  </AccountPage>;
}

export function BranchPromotionPreference({ branchId, accessToken, disabled = false, onDirty, onBusy }) {
  const [stored, setStored] = useState(null);
  const [enabled, setEnabled] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [conflict, setConflict] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false), mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let active = true;
    getPromotionPreference(accessToken, branchId).then(data => {
      if (!validPromotionPreference(data, branchId)) throw new Error('invalid_preference');
      if (!active) return;
      setStored(data); setEnabled(data.promotions_opt_in); onDirty(false);
    }).catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [accessToken, branchId, attempt, onDirty]);

  function reload() {
    if (saving.current || disabled) return;
    setLoading(true); setLoadError(false); setFeedback(null); setConflict(false);
    setStored(null); setEnabled(null); onDirty(false); setAttempt(value => value + 1);
  }
  function toggle(value) {
    if (saving.current || disabled || loading || !stored || conflict) return;
    setEnabled(value); onDirty(value !== stored.promotions_opt_in); setFeedback(null);
  }
  async function save() {
    if (saving.current || disabled || !stored || enabled === stored.promotions_opt_in || conflict) return;
    saving.current = true; setBusy(true); onBusy(true); setFeedback(null);
    try {
      const result = await savePromotionPreference(accessToken, branchId, enabled, stored.updated_at);
      if (!mounted.current) return;
      if (!validPromotionPreference(result, branchId) || result.promotions_opt_in !== enabled) throw new Error('not_confirmed');
      setStored(result); setEnabled(result.promotions_opt_in); onDirty(false);
      setFeedback({ message: 'Preferencias guardadas para esta tienda.' });
    } catch (failure) {
      if (!mounted.current) return;
      const changed = failure?.status === 409;
      setConflict(changed);
      setFeedback({ error: true, message: changed
        ? 'La preferencia cambió en otra sesión. Vuelve a consultarla antes de guardar.'
        : 'No pudimos confirmar el cambio. Tu elección sigue aquí para reintentar.' });
    } finally {
      saving.current = false;
      if (mounted.current) { setBusy(false); onBusy(false); }
    }
  }

  if (loading) return <AccountLoading label="Cargando preferencias…" />;
  if (loadError || !stored) return <>
    <AccountFeedback error message="No pudimos cargar tus preferencias. Intenta de nuevo." />
    <AccountAction secondary disabled={disabled} onPress={reload}>Reintentar preferencias</AccountAction>
  </>;
  const dirty = enabled !== stored.promotions_opt_in;
  return <>
    <AccountSection title="Promociones de tus favoritos">
      <AccountToggle label="Recibir promociones de esta tienda" value={enabled} last
        disabled={disabled || busy || conflict} onChange={toggle} />
    </AccountSection>
    <Text style={S.detail}>Esta elección solo afecta a avisos futuros. No cambia tus favoritos.</Text>
    <AccountFeedback message={feedback?.message} error={feedback?.error} />
    {conflict ? <AccountAction secondary disabled={disabled || busy} onPress={reload}>Volver a consultar</AccountAction> : null}
    <AccountAction loading={busy} disabled={disabled || !dirty || conflict} onPress={save}>Guardar preferencias</AccountAction>
    {dirty && !conflict ? <AccountAction secondary disabled={disabled || busy} onPress={() => {
      if (saving.current) return;
      setEnabled(stored.promotions_opt_in); onDirty(false); setFeedback(null);
    }}>Descartar cambios</AccountAction> : null}
  </>;
}
