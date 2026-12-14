import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { FeedbackDialog } from '../../components/FeedbackDialog';
import { mexicanTimezones } from '../../config/timezones';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { getBranchDetail, updateBranch } from '../../services/branchService';
import {
  BUSINESS_CATEGORIES,
  WEEKDAYS,
  evaluateBranchScheduleClient,
  formatOperatingDays,
  isValidTime24,
} from '../../utils/branchStatus';
import { describeError } from '../../utils/errorMessages';
import { useAsyncAction } from '../../utils/useAsyncAction';
import { branchStyles as B } from '../../theme/branch';
import {
  BranchAction, BranchCard, BranchChoices, BranchField, BranchLoading,
  BranchNotice, BranchPage, BranchStatus, BranchTimeZone, BranchToggle,
} from './BranchUI';

function toFormState(data) {
  const hasSchedule = Boolean(data?.opening_time && data?.closing_time);
  return {
    name: data?.name || '',
    address: data?.address || '',
    category: data?.category || 'General',
    timezone: data?.timezone || 'America/Tijuana',
    phone: data?.phone || '',
    description: data?.description || '',
    scheduleEnabled: hasSchedule,
    opening_time: data?.opening_time || '09:00',
    closing_time: data?.closing_time || '21:00',
    operating_days: Array.isArray(data?.operating_days) && data.operating_days.length
      ? data.operating_days
      : [1, 2, 3, 4, 5, 6, 7],
    is_temporarily_closed: Boolean(data?.is_temporarily_closed),
    max_capacity_people: data?.max_capacity_people ? String(data.max_capacity_people) : '',
    occupancy_near_pct: data?.occupancy_near_pct !== undefined && data?.occupancy_near_pct !== null
      ? String(Math.round(Number(data.occupancy_near_pct)))
      : '80',
  };
}

export default function EditBranchScreen({ go }) {
  const { accessToken } = useAuth();
  const { branchId, reloadBranches } = useDevices();
  return (
    <EditBranchForm
      key={`${branchId || 'none'}:${accessToken || ''}`}
      go={go}
      branchId={branchId}
      accessToken={accessToken}
      reloadBranches={reloadBranches}
    />
  );
}

function EditBranchForm({ go, branchId, accessToken, reloadBranches }) {
  const [branchCode, setBranchCode] = useState('');
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(Boolean(branchId && accessToken));
  const [loadError, setLoadError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const task = useAsyncAction();

  useEffect(() => {
    if (!branchId || !accessToken) {
      return undefined;
    }
    let active = true;
    getBranchDetail(branchId, accessToken)
      .then((data) => {
        if (!active) return;
        setBranchCode(data.code || '');
        setForm(toFormState(data));
        setLoadError('');
      })
      .catch((failure) => {
        if (active) setLoadError(describeError(failure).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [branchId, accessToken, reloadTick]);

  const retryLoad = () => {
    setLoadError('');
    setLoading(true);
    setReloadTick((n) => n + 1);
  };

  const update = (key) => (value) => setForm((old) => (old ? { ...old, [key]: value } : old));

  const toggleDay = (dayId) => {
    if (!form || task.loading) return;
    const exists = form.operating_days.includes(dayId);
    if (exists && form.operating_days.length === 1) {
      return task.setError('Debe quedar al menos un día abierto.');
    }
    task.setError('');
    const next = exists
      ? form.operating_days.filter((d) => d !== dayId)
      : [...form.operating_days, dayId].sort((a, b) => a - b);
    update('operating_days')(next);
  };

  const liveSchedule = useMemo(() => {
    if (!form) return null;
    return evaluateBranchScheduleClient({
      timezone: form.timezone,
      opening_time: form.scheduleEnabled ? form.opening_time : null,
      closing_time: form.scheduleEnabled ? form.closing_time : null,
      operating_days: form.operating_days,
      is_temporarily_closed: form.is_temporarily_closed,
    });
  }, [form]);

  const scheduleStatus = useMemo(() => {
    if (!form || !liveSchedule) return null;
    if (liveSchedule.status === 'temporarily_closed') {
      return { state: 'warning', text: 'Cerrada temporalmente', detail: 'La tienda está marcada como cerrada.' };
    }
    if (liveSchedule.isOpen === null) {
      return { state: 'neutral', text: 'Sin horario definido', detail: 'Escribe la apertura y el cierre para mostrar el estado de la tienda.' };
    }
    const detail = `${form.opening_time} a ${form.closing_time} · ${formatOperatingDays(form.operating_days)}`;
    return liveSchedule.isOpen
      ? { state: 'open', text: 'Abierta ahora', detail }
      : { state: 'closed', text: 'Cerrada ahora', detail };
  }, [form, liveSchedule]);

  const currentTimezone = form?.timezone;
  const timezoneOptions = useMemo(() => {
    if (!currentTimezone) return mexicanTimezones;
    if (mexicanTimezones.some((z) => z.value === currentTimezone)) return mexicanTimezones;
    return [{ label: `Actual — ${currentTimezone}`, value: currentTimezone }, ...mexicanTimezones];
  }, [currentTimezone]);

  const submit = async () => {
    if (!form || !branchId) return;
    task.setError('');
    if (form.name.trim().length < 2) return task.setError('Escribe un nombre de al menos 2 caracteres.');
    if (form.address.trim().length < 5) return task.setError('Escribe una dirección válida (mínimo 5 caracteres).');
    if (!form.category.trim()) return task.setError('Indica el rubro de la tienda.');

    if (form.scheduleEnabled) {
      if (!isValidTime24(form.opening_time) || !isValidTime24(form.closing_time)) {
        return task.setError('Escribe las horas como 09:00 y 21:00.');
      }
      if (form.opening_time.trim() === form.closing_time.trim()) {
        return task.setError('La apertura y el cierre deben ser distintos.');
      }
      if (!form.operating_days.length) {
        return task.setError('Elige al menos un día abierto.');
      }
    }

    let maxCap = null;
    if (form.max_capacity_people.trim()) {
      const parsedCap = Number(form.max_capacity_people.trim());
      if (!Number.isInteger(parsedCap) || parsedCap < 1 || parsedCap > 100000) {
        return task.setError('La capacidad debe ser un número entero entre 1 y 100,000.');
      }
      maxCap = parsedCap;
    }

    const nearPct = Number(form.occupancy_near_pct.trim() || '80');
    if (!Number.isFinite(nearPct) || nearPct < 10 || nearPct > 99) {
      return task.setError('El aviso de afluencia debe estar entre 10% y 99%.');
    }

    const payload = {
      name: form.name.trim(),
      address: form.address.trim(),
      category: form.category.trim(),
      timezone: form.timezone,
      phone: form.phone.trim() || null,
      description: form.description.trim() || null,
      opening_time: form.scheduleEnabled ? form.opening_time.trim() : null,
      closing_time: form.scheduleEnabled ? form.closing_time.trim() : null,
      operating_days: form.operating_days,
      is_temporarily_closed: Boolean(form.is_temporarily_closed),
      max_capacity_people: maxCap,
      occupancy_near_pct: Math.round(nearPct),
    };

    const result = await task.run(() => updateBranch(branchId, payload, accessToken));
    if (!result) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Corregir datos', onClose: () => setFeedback(null) });
    }
    setBranchCode(result.code || branchCode);
    setForm(toFormState(result));
    reloadBranches();
    setFeedback({
      variant: 'success',
      title: 'Tienda actualizada',
      message: `"${result.name}" guardó su información y horario. La selección de sucursal ya refleja su estado.`,
      actionLabel: 'Entendido',
      onClose: () => setFeedback(null),
    });
  };

  const busy = loading || task.loading;

  return (
    <BranchPage go={go} busy={busy} caption={branchCode ? `Código ${branchCode}` : undefined}>
      {!branchId ? (
        <BranchNotice title="Sin sucursal">No hay una sucursal seleccionada para editar.</BranchNotice>
      ) : loading ? (
        <BranchLoading>Cargando información de la tienda…</BranchLoading>
      ) : loadError ? (
        <>
          <BranchNotice title="No pudimos cargar la tienda">{loadError}</BranchNotice>
          <BranchAction secondary onPress={retryLoad}>Reintentar</BranchAction>
        </>
      ) : form ? (
        <>
          {scheduleStatus ? <BranchStatus {...scheduleStatus} /> : null}

          <BranchCard title="Datos de la tienda">
            <BranchField label="Nombre" value={form.name} onChangeText={update('name')}
              placeholder="Ej. Sucursal Centro" disabled={busy} />
            <BranchField label="Dirección" value={form.address} onChangeText={update('address')}
              placeholder="Calle, número y colonia" disabled={busy} />
            <BranchField label="Rubro" value={form.category} onChangeText={update('category')}
              placeholder="Ej. Abarrotes, Farmacia" disabled={busy} />
            <BranchChoices options={BUSINESS_CATEGORIES} label="Rubros sugeridos" disabled={busy}
              isSelected={(cat) => form.category.trim().toLowerCase() === cat.toLowerCase()}
              onSelect={(cat) => update('category')(cat)} />
            <BranchField label="Teléfono (opcional)" value={form.phone} onChangeText={update('phone')}
              placeholder="Ej. 664 123 4567" keyboardType="phone-pad" autoCapitalize="none" disabled={busy} />
            <BranchField label="Descripción o servicios (opcional)" value={form.description}
              onChangeText={update('description')} placeholder="Ej. Pagos con tarjeta, envíos a domicilio"
              multiline disabled={busy} />
          </BranchCard>

          <BranchCard title="Horario" hint="Así se muestra la tienda a clientes y personal.">
            <BranchToggle label="Cerrar tienda temporalmente" value={form.is_temporarily_closed}
              onValueChange={update('is_temporarily_closed')} disabled={busy} />
            <BranchToggle label="Abrir según un horario" value={form.scheduleEnabled}
              onValueChange={update('scheduleEnabled')} disabled={busy} />
            {form.scheduleEnabled ? (
              <>
                <View style={B.inputRow}>
                  <BranchField label="Abre" value={form.opening_time} onChangeText={update('opening_time')}
                    placeholder="09:00" keyboardType="numbers-and-punctuation" autoCapitalize="none"
                    style={B.timeField} disabled={busy} />
                  <BranchField label="Cierra" value={form.closing_time} onChangeText={update('closing_time')}
                    placeholder="21:00" keyboardType="numbers-and-punctuation" autoCapitalize="none"
                    style={B.timeField} disabled={busy} />
                </View>
                <BranchChoices options={WEEKDAYS} label="Días en que abre" disabled={busy}
                  isSelected={(day) => form.operating_days.includes(day.id)}
                  onSelect={(day) => toggleDay(day.id)} />
              </>
            ) : null}
            <BranchTimeZone value={form.timezone} options={timezoneOptions}
              onChange={update('timezone')} disabled={busy} />
          </BranchCard>

          <BranchCard title="Aforo">
            <BranchField label="Capacidad máxima de personas (opcional)" value={form.max_capacity_people}
              onChangeText={update('max_capacity_people')} placeholder="Ej. 50"
              keyboardType="number-pad" autoCapitalize="none" disabled={busy} />
            <BranchField label="Aviso de afluencia alta (%)" value={form.occupancy_near_pct}
              onChangeText={update('occupancy_near_pct')} placeholder="80"
              keyboardType="number-pad" autoCapitalize="none" disabled={busy} />
          </BranchCard>

          <View style={B.footer}>
            {task.error ? <BranchNotice tone="error" title="Revisa estos datos">{task.error}</BranchNotice> : null}
            <BranchAction loading={task.loading} onPress={submit}>Guardar cambios</BranchAction>
          </View>
        </>
      ) : null}

      <FeedbackDialog
        visible={Boolean(feedback)}
        variant={feedback?.variant}
        title={feedback?.title}
        message={feedback?.message}
        code={feedback?.code}
        hint={feedback?.hint}
        actionLabel={feedback?.actionLabel}
        onClose={feedback?.onClose}
      />
    </BranchPage>
  );
}
