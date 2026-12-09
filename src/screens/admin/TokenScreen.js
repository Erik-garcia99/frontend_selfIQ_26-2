import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { FeedbackDialog } from '../../components/FeedbackDialog';
import { issueBusinessToken, issueBranchToken } from '../../services/branchService';
import { getCustomerOrgCode, issueCustomerOrgCode } from '../../services/settingsService';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { useAsyncAction } from '../../utils/useAsyncAction';
import { describeError } from '../../utils/errorMessages';
import { isSuperuser, isUuid, canManageCustomerOrgCode } from '../../utils/validation';
import { tokenStyles as S } from '../../theme/tokens';
import {
  TokenPage, TokenCard, TokenNotice, TokenAction, TokenCode,
  TokenField, TokenChoices, TokenLoading, TokenSheet,
} from './TokenUI';

export default function TokenScreen({ go }) {
  const { user, accessToken } = useAuth();
  const { branchId, branches } = useDevices();
  const [mode, setMode] = useState('branch');
  // Se deriva de la tienda elegida mientras la persona no escriba otro ID.
  const [customId, setCustomId] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [issued, setIssued] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [orgCode, setOrgCode] = useState(null);
  const [orgLoaded, setOrgLoaded] = useState(false);
  const [orgError, setOrgError] = useState('');
  const [orgConfirmed, setOrgConfirmed] = useState(false);
  const [orgNotice, setOrgNotice] = useState('');
  const [orgActionError, setOrgActionError] = useState('');
  const [orgAttempt, setOrgAttempt] = useState(0);

  const task = useAsyncAction();
  const orgTask = useAsyncAction();
  const orgId = user?.organization_id;
  const canCode = canManageCustomerOrgCode(user);
  const branchName = branches.find((branch) => branch.id === branchId)?.name || '';
  const id = customId ?? (mode === 'branch' ? branchId || user?.branch_id || '' : orgId || '');

  // El código ya existe en la base de datos: al entrar se consulta el vigente
  // en vez de mostrar la pantalla vacía como si se hubiera perdido.
  useEffect(() => {
    if (!canCode || !orgId) return undefined;
    let active = true;
    getCustomerOrgCode(orgId, accessToken)
      .then((data) => {
        if (!active) return;
        setOrgCode(data?.customer_code || null);
        setOrgError('');
        setOrgLoaded(true);
      })
      .catch((failure) => {
        if (!active) return;
        setOrgError(describeError(failure).message);
        setOrgLoaded(true);
      });
    return () => { active = false; };
  }, [canCode, orgId, accessToken, orgAttempt]);

  const retryOrgCode = () => {
    setOrgLoaded(false);
    setOrgError('');
    setOrgActionError('');
    setOrgAttempt((attempt) => attempt + 1);
  };

  const changeMode = (next) => {
    setMode(next);
    setCustomId(null);
    setConfirmed(false);
    task.setError('');
  };

  const generateOrgCode = async () => {
    if (!orgId) { setOrgError('No hay una organización asociada a tu cuenta.'); return; }
    if (orgCode && !orgConfirmed) {
      setOrgConfirmed(true); setOrgNotice(''); setOrgActionError('');
      return;
    }
    const result = await orgTask.run(() => issueCustomerOrgCode(orgId, accessToken));
    setOrgConfirmed(false);
    if (!result) {
      setOrgActionError(describeError(orgTask.getFailure()).message);
      return;
    }
    setOrgCode(result.customer_code || null);
    setOrgActionError('');
    setOrgNotice('El código nuevo ya está activo. Compártelo con tus clientes.');
  };

  const submit = async () => {
    if (!isUuid(id)) return task.setError('Escribe un identificador válido.');
    if (!confirmed) { setConfirmed(true); return; }
    const branchMode = mode === 'branch';
    const result = await task.run(() => branchMode ? issueBranchToken(id.trim(), accessToken) : issueBusinessToken(id.trim(), accessToken));
    setConfirmed(false);
    if (!result) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Entendido', onClose: () => setFeedback(null) });
    }
    const issuedToken = {
      title: branchMode ? 'Clave de registro de la tienda' : 'Clave de registro de la empresa',
      token: branchMode ? result.branch_token : result.business_token,
      id: id.trim(), idLabel: branchMode ? 'Tienda' : 'Empresa',
      detail: branchMode
        ? 'Úsala para registrar personas y conectar los equipos de esta tienda. Actualiza los equipos que tenían la clave anterior.'
        : 'Entrega esta clave al propietario de la empresa para crear sus tiendas.',
    };
    setFeedback({
      variant: 'success', title: 'Clave generada',
      message: branchMode ? 'La clave de la tienda quedó emitida y las anteriores fueron revocadas.' : 'La clave de la empresa quedó emitida y las anteriores fueron revocadas.',
      hint: 'Se muestra una sola vez: no se puede volver a consultar. Cópiala ahora.',
      actionLabel: 'Ver clave',
      onClose: () => { setFeedback(null); setIssued(issuedToken); },
    });
  };

  return <TokenPage go={go} busy={task.loading || orgTask.loading}>
    {canCode ? <TokenCard title="Código para clientes"
      hint="Tus clientes usan este código al crear su cuenta para quedar asociados a tu organización.">
      {!orgId ? <TokenNotice tone="error" title="Sin organización">
        No hay una organización asociada a tu cuenta.
      </TokenNotice> : !orgLoaded ? <TokenLoading>Consultando el código actual…</TokenLoading> : orgError ? <>
        <TokenNotice tone="error" title="No pudimos consultar el código">{orgError}</TokenNotice>
        <TokenAction secondary onPress={retryOrgCode}>Reintentar</TokenAction>
      </> : <>
        <TokenCode code={orgCode}
          emptyText="Todavía no hay un código activo. Genera uno para que tus clientes se asocien a tu organización." />
        {orgNotice ? <TokenNotice tone="success" title="Código actualizado">{orgNotice}</TokenNotice> : null}
        {orgActionError ? <TokenNotice tone="error" title="No se pudo generar el código">{orgActionError}</TokenNotice> : null}
        {orgConfirmed ? <>
          <TokenNotice tone="warning" title="¿Generar un código nuevo?">
            El código anterior dejará de servir para nuevas cuentas. Los clientes ya registrados no se verán afectados.
          </TokenNotice>
          <TokenAction loading={orgTask.loading} onPress={generateOrgCode}>Sí, generar código nuevo</TokenAction>
          <TokenAction secondary disabled={orgTask.loading} onPress={() => setOrgConfirmed(false)}>Cancelar</TokenAction>
        </> : <TokenAction secondary={Boolean(orgCode)} disabled={orgTask.loading} onPress={generateOrgCode}>
          {orgCode ? 'Generar código nuevo' : 'Generar código'}
        </TokenAction>}
      </>}
    </TokenCard> : null}

    <TokenCard title="Claves para personas y equipos"
      hint="Se muestran una sola vez al generarlas. Cópialas antes de salir de la pantalla.">
      {isSuperuser(user) ? <TokenChoices options={[['branch', 'Esta tienda'], ['business', 'Toda la empresa']]}
        value={mode} onChange={changeMode} disabled={task.loading} /> : null}
      <TokenField label={mode === 'branch' ? 'Identificador de la tienda' : 'Identificador de la empresa'}
        value={id} onChangeText={(value) => { setCustomId(value); setConfirmed(false); task.setError(''); }}
        editable={!task.loading}
        hint={mode === 'branch' && branchName
          ? `${branchName} es la tienda elegida en la app. Puedes cambiar el identificador si lo necesitas.`
          : 'Se completa con lo que tengas elegido; puedes cambiarlo si lo necesitas.'} />
      <Text style={S.cardHint}>{mode === 'branch'
        ? 'Genera una clave de registro para personas y equipos de esta tienda.'
        : 'Genera la clave global para crear tiendas de esta empresa.'}</Text>
      {confirmed ? <TokenNotice tone="warning" title="Antes de generar">
        {mode === 'branch'
          ? 'Esta emisión reemplazará las claves anteriores y desconectará los equipos de esta tienda. Pulsa nuevamente para confirmar.'
          : 'Esta emisión reemplazará las claves globales anteriores de la empresa. Pulsa nuevamente para confirmar.'}
      </TokenNotice> : null}
      {task.error ? <TokenNotice tone="error" title="No se pudo generar la clave">{task.error}</TokenNotice> : null}
      <TokenAction loading={task.loading} onPress={submit}>
        {confirmed ? 'Confirmar emisión y reemplazo' : 'Generar clave'}
      </TokenAction>
      {confirmed ? <TokenAction secondary disabled={task.loading} onPress={() => setConfirmed(false)}>Cancelar</TokenAction> : null}
    </TokenCard>

    <TokenSheet visible={Boolean(issued)} title={issued?.title} token={issued?.token}
      idLabel={issued?.idLabel} id={issued?.id} detail={issued?.detail}
      onClose={() => setIssued(null)} />
    <FeedbackDialog visible={Boolean(feedback)} variant={feedback?.variant} title={feedback?.title}
      message={feedback?.message} code={feedback?.code} hint={feedback?.hint}
      actionLabel={feedback?.actionLabel} onClose={feedback?.onClose} />
  </TokenPage>;
}
