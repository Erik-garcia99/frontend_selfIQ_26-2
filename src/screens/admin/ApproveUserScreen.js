import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { FeedbackDialog } from '../../components/FeedbackDialog';
import { useAuth } from '../../context/AuthContext';
import { approveUser, getPendingUsers, rejectUser } from '../../services/authService';
import { useAsyncAction } from '../../utils/useAsyncAction';
import { describeError } from '../../utils/errorMessages';
import { canApprove, roleLabel } from '../../utils/validation';
import { peopleStyles as P } from '../../theme/people';
import {
  PeopleAction, PeopleDetailRow, PeopleNotice, PeoplePage, PeoplePager, PeopleRow, PeopleSheet,
} from './PeopleUI';

const formatDate = (value) => {
  if (!value) return '—';
  try { return new Date(value).toLocaleString(); } catch { return String(value); }
};

export default function ApproveUserScreen({ go, params }) {
  const back = params?.back || 'panel';
  const { user, accessToken } = useAuth();
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const task = useAsyncAction();

  useEffect(() => {
    let active = true;
    getPendingUsers(accessToken)
      .then((data) => { if (active) setPending(Array.isArray(data) ? data : []); })
      .catch((failure) => { if (active) setListError(describeError(failure).message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [accessToken, attempt]);

  const retryLoad = () => {
    setListError('');
    setLoading(true);
    setAttempt((value) => value + 1);
  };

  const pages = Math.max(1, Math.ceil(pending.length / 5));
  const safePage = Math.min(page, pages);
  const visible = pending.slice((safePage - 1) * 5, safePage * 5);
  const removePending = (id) => setPending((old) => old.filter((item) => item.id !== id));

  const approve = async () => {
    if (!selected) return;
    const result = await task.run(() => approveUser(selected.id, accessToken));
    if (!result) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Entendido', onClose: () => setFeedback(null) });
    }
    const name = `${result.first_name || ''} ${result.last_name || ''}`.trim();
    removePending(selected.id); setSelected(null);
    setFeedback({ variant: 'success', title: 'Cuenta aprobada',
      message: `${name} ya puede iniciar sesión.`,
      hint: `${roleLabel(result)} · ${result.email}`, actionLabel: 'Entendido', onClose: () => setFeedback(null) });
  };

  const reject = async () => {
    if (!selected) return;
    const result = await task.run(() => rejectUser(selected.id, accessToken));
    if (!result) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Entendido', onClose: () => setFeedback(null) });
    }
    removePending(selected.id); setSelected(null);
    setFeedback({ variant: 'success', title: 'Cuenta rechazada',
      message: 'La cuenta quedó desactivada y no podrá iniciar sesión.',
      actionLabel: 'Entendido', onClose: () => setFeedback(null) });
  };

  const frame = { go, back, backLabel: 'Personas', title: 'Cuentas por aprobar', busy: task.loading || loading };

  if (!canApprove(user)) {
    return <PeoplePage {...frame}>
      <PeopleNotice title="Sin permiso">Tu cuenta no tiene permisos para aprobar cuentas.</PeopleNotice>
    </PeoplePage>;
  }

  return <PeoplePage {...frame}>
    {loading ? <PeopleNotice>Cargando cuentas pendientes…</PeopleNotice> : null}
    {listError ? <PeopleNotice tone="error" title="No pudimos cargar las cuentas">{listError}</PeopleNotice> : null}
    {listError ? <PeopleAction secondary onPress={retryLoad}>Reintentar</PeopleAction> : null}
    {!loading && !listError && pending.length === 0 ? (
      <PeopleNotice>No hay cuentas pendientes de aprobación.</PeopleNotice>
    ) : null}
    {!loading && !listError && pending.length > 0 ? <View style={P.list}>
      {visible.map((item) => <PeopleRow key={item.id}
        title={`${item.first_name || ''} ${item.last_name || ''}`.trim() || item.email}
        detail={`${item.email}${item.phone_number ? ` · ${item.phone_number}` : ''}`}
        onPress={() => setSelected(item)} />)}
    </View> : null}
    {!listError && pages > 1 ? <PeoplePager page={safePage} pageCount={pages}
      onChange={setPage} /> : null}
    {task.error ? <PeopleNotice tone="error">{task.error}</PeopleNotice> : null}

    <PeopleSheet visible={Boolean(selected)} title="Datos de la cuenta"
      onClose={() => setSelected(null)} busy={task.loading}>
      {selected ? <>
        <PeopleDetailRow label="Nombre" value={`${selected.first_name || ''} ${selected.last_name || ''}`.trim()} />
        <PeopleDetailRow label="Correo" value={selected.email} />
        <PeopleDetailRow label="Teléfono" value={selected.phone_number} />
        <PeopleDetailRow label="Rol solicitado" value={roleLabel(selected)} />
        <PeopleDetailRow label="Sucursal" value={selected.branch_id ? 'Sucursal asignada' : 'Sin sucursal asignada'} />
        <PeopleDetailRow label="Registrado" value={formatDate(selected.created_at)} />
        <PeopleNotice>La cuenta sigue pendiente hasta que la apruebes o la rechaces.</PeopleNotice>
        {task.error ? <PeopleNotice tone="error">{task.error}</PeopleNotice> : null}
        <PeopleAction loading={task.loading} onPress={approve}>Aprobar cuenta</PeopleAction>
        <PeopleAction secondary loading={task.loading} onPress={reject}>Rechazar cuenta</PeopleAction>
        <PeopleAction secondary disabled={task.loading} onPress={() => setSelected(null)}>Cancelar</PeopleAction>
      </> : null}
    </PeopleSheet>

    <FeedbackDialog visible={Boolean(feedback)} variant={feedback?.variant} title={feedback?.title}
      message={feedback?.message} code={feedback?.code} hint={feedback?.hint}
      actionLabel={feedback?.actionLabel} onClose={feedback?.onClose} />
  </PeoplePage>;
}
