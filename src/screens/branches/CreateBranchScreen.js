import { useState } from 'react';
import { View } from 'react-native';
import { FeedbackDialog } from '../../components/FeedbackDialog';
import { createBranch } from '../../services/branchService';
import { useAuth } from '../../context/AuthContext';
import { useAsyncAction } from '../../utils/useAsyncAction';
import { describeError } from '../../utils/errorMessages';
import { mexicanTimezones } from '../../config/timezones';
import { branchStyles as B } from '../../theme/branch';
import {
  BranchPage, BranchCard, BranchField, BranchAction, BranchNotice,
  BranchTimeZone, BranchTokenSheet,
} from './BranchUI';

const empty = { registration_token: '', name: '', address: '', timezone: 'America/Tijuana', category: '' };

export default function CreateBranchScreen({ go }) {
  const [form, setForm] = useState(empty);
  const [issued, setIssued] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const { accessToken } = useAuth();
  const task = useAsyncAction();
  const update = (key) => (value) => setForm((old) => ({ ...old, [key]: value }));

  const submit = async () => {
    if (!form.registration_token.trim() || form.name.trim().length < 2
      || form.address.trim().length < 5 || !form.category.trim()) {
      return task.setError('Completa la clave de la empresa, el nombre, la dirección y el rubro de la tienda.');
    }
    const name = form.name.trim();
    const result = await task.run(() => createBranch(
      Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()])),
      accessToken));
    if (!result) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Corregir datos', onClose: () => setFeedback(null) });
    }
    setForm(empty);
    setFeedback({
      variant: 'success', title: 'Tienda creada',
      message: `"${name}" quedó creada y ya puede recibir personas y equipos.`,
      hint: 'Guarda la clave ahora: no se puede volver a mostrar.',
      actionLabel: 'Ver clave',
      onClose: () => {
        setFeedback(null);
        setIssued({
          title: 'Clave de la tienda', token: result.branch_token, idLabel: 'Tienda', id: result.id,
          detail: 'Esta clave permite registrar a las personas de la tienda y conectar sus equipos. No es la clave global de la empresa.',
        });
      },
    });
  };

  return <BranchPage go={go} busy={task.loading} title="Agregar tienda" back="panel"
    backLabel="Tienda" showBranchSwitcher={false}
    caption="Se sumará una tienda nueva a tu empresa.">
    <BranchCard title="Datos de la tienda">
      <BranchField label="Nombre de la tienda" value={form.name} onChangeText={update('name')}
        placeholder="Ej. Sucursal Centro" disabled={task.loading} />
      <BranchField label="Dirección" value={form.address} onChangeText={update('address')}
        placeholder="Calle, número y colonia" disabled={task.loading} />
      <BranchField label="Rubro del negocio" value={form.category} onChangeText={update('category')}
        placeholder="Ej. Abarrotes" disabled={task.loading} />
    </BranchCard>

    <BranchCard title="Acceso de la tienda"
      hint="Se usa la clave global de la empresa para autorizar la creación; la tienda recibe después su propia clave.">
      <BranchField label="Clave de la empresa" value={form.registration_token}
        onChangeText={update('registration_token')} autoCapitalize="none" disabled={task.loading}
        placeholder="La clave global de tu empresa" />
    </BranchCard>

    <BranchCard title="Zona horaria" hint="Define la hora que verán clientes y personal.">
      <BranchTimeZone value={form.timezone} options={mexicanTimezones}
        onChange={update('timezone')} disabled={task.loading} />
    </BranchCard>

    <View style={B.footer}>
      {task.error ? <BranchNotice tone="error" title="Revisa estos datos">{task.error}</BranchNotice> : null}
      <BranchAction loading={task.loading} loadingLabel="Creando…" onPress={submit}>Crear tienda</BranchAction>
    </View>

    <BranchTokenSheet visible={Boolean(issued)} title={issued?.title} token={issued?.token}
      idLabel={issued?.idLabel} id={issued?.id} detail={issued?.detail}
      onClose={() => setIssued(null)} />
    <FeedbackDialog visible={Boolean(feedback)} variant={feedback?.variant} title={feedback?.title}
      message={feedback?.message} code={feedback?.code} hint={feedback?.hint}
      actionLabel={feedback?.actionLabel} onClose={feedback?.onClose} />
  </BranchPage>;
}
