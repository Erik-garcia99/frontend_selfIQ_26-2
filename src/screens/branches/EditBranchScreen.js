import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { FieldCard, Head, Info, Primary, Screen, SectionLabel, ToggleRow } from '../../components/layout';
import { Message } from '../../components/ui';
import { FeedbackDialog } from '../../components/FeedbackDialog';
import BranchSwitcher from '../../components/BranchSwitcher';
import { mexicanTimezones } from '../../config/timezones';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { getBranchDetail, updateBranch } from '../../services/branchService';
import { colors as C } from '../../theme/colors';
import { layoutStyles as L } from '../../theme/layout';
import {
  BUSINESS_CATEGORIES,
  WEEKDAYS,
  evaluateBranchScheduleClient,
  formatOperatingDays,
  isValidTime24,
  shiftTimeMinutes,
} from '../../utils/branchStatus';
import { describeError } from '../../utils/errorMessages';
import { useAsyncAction } from '../../utils/useAsyncAction';

const OPEN_PRESETS = ['07:00', '08:00', '09:00', '10:00'];
const CLOSE_PRESETS = ['18:00', '20:00', '21:00', '22:00', '23:00'];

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

function TimeControl({ label, value, onChange, presets, disabled }) {
  return (
    <View style={L.fieldCard}>
      <Text style={L.fieldCardLabel}>{label} (24 h · HH:MM)</Text>
      <View style={styles.timeRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Restar 30 minutos a ${label}`}
          disabled={disabled}
          onPress={() => onChange(shiftTimeMinutes(value, -30, presets[0]))}
          style={({ pressed }) => [styles.stepperBtn, pressed && { opacity: 0.75 }]}
        >
          <Text style={styles.stepperText}>-30m</Text>
        </Pressable>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          editable={!disabled}
          placeholder="09:00"
          placeholderTextColor={C.mutedSoft}
          keyboardType="numbers-and-punctuation"
          autoCapitalize="none"
          maxLength={5}
          style={[L.fieldCardValue, styles.timeInput]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Sumar 30 minutos a ${label}`}
          disabled={disabled}
          onPress={() => onChange(shiftTimeMinutes(value, 30, presets[0]))}
          style={({ pressed }) => [styles.stepperBtn, pressed && { opacity: 0.75 }]}
        >
          <Text style={styles.stepperText}>+30m</Text>
        </Pressable>
      </View>
      <View style={styles.chipWrap}>
        {presets.map((preset) => {
          const active = value === preset;
          return (
            <Pressable
              key={preset}
              disabled={disabled}
              onPress={() => onChange(preset)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{preset}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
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
  const [tzOpen, setTzOpen] = useState(false);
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
      return task.setError('Debe quedar al menos un día de atención seleccionado.');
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
    if (!form.category.trim()) return task.setError('Indica el rubro o giro de la tienda.');

    if (form.scheduleEnabled) {
      if (!isValidTime24(form.opening_time) || !isValidTime24(form.closing_time)) {
        return task.setError('Usa formato de 24 horas HH:MM para apertura y cierre (ej. 09:00 y 21:00).');
      }
      if (form.opening_time.trim() === form.closing_time.trim()) {
        return task.setError('La hora de apertura y la de cierre no pueden ser iguales.');
      }
      if (!form.operating_days.length) {
        return task.setError('Selecciona al menos un día de operación.');
      }
    }

    let maxCap = null;
    if (form.max_capacity_people.trim()) {
      const parsedCap = Number(form.max_capacity_people.trim());
      if (!Number.isInteger(parsedCap) || parsedCap < 1 || parsedCap > 100000) {
        return task.setError('La capacidad máxima debe ser un número entero entre 1 y 100,000.');
      }
      maxCap = parsedCap;
    }

    const nearPct = Number(form.occupancy_near_pct.trim() || '80');
    if (!Number.isFinite(nearPct) || nearPct < 10 || nearPct > 99) {
      return task.setError('El umbral de afluencia alta debe estar entre 10% y 99%.');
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
    <Screen go={go} active="panel">
      <Head
        title="Información de la tienda"
        back="Panel"
        onBack={() => go('panel')}
        subtitle={branchCode ? `Código ${branchCode} · Datos generales, horario y aforo` : 'Edita datos generales, horario y zona horaria'}
      />

      <View style={{ marginBottom: 14, alignItems: 'flex-start' }}>
        <BranchSwitcher />
      </View>

      {!branchId ? (
        <Info title="Sin sucursal">No hay una sucursal seleccionada para editar.</Info>
      ) : loading ? (
        <View style={[L.cardSoft, styles.centerRow]}>
          <ActivityIndicator size="small" color={C.navy} />
          <Text style={[L.cardText, { marginLeft: 10 }]}>Cargando información de la tienda…</Text>
        </View>
      ) : loadError ? (
        <View style={L.cardSoft}>
          <Text style={[L.cardTitle, { color: C.dangerText }]}>No pudimos cargar la tienda</Text>
          <Text style={L.cardText}>{loadError}</Text>
          <Primary variant="light" onPress={retryLoad}>Reintentar</Primary>
        </View>
      ) : form ? (
        <>
          {liveSchedule ? (
            <View style={[
              L.cardSoft,
              liveSchedule.isOpen === false ? styles.bannerClosed : liveSchedule.isOpen === true ? styles.bannerOpen : null,
            ]}>
              <View style={styles.bannerHeader}>
                <Text style={L.cardTitle}>Estado actual por horario</Text>
                <View style={[
                  styles.statusBadge,
                  liveSchedule.isOpen === false ? styles.badgeClosed : liveSchedule.isOpen === true ? styles.badgeOpen : styles.badgeNeutral,
                ]}>
                  <Text style={styles.badgeText}>
                    {liveSchedule.isOpen === false ? 'Offline · Cerrado' : liveSchedule.isOpen === true ? 'Online · Abierto' : 'Sin horario'}
                  </Text>
                </View>
              </View>
              <Text style={L.cardText}>
                {liveSchedule.label}
                {form.scheduleEnabled ? ` · ${form.opening_time} a ${form.closing_time} (${formatOperatingDays(form.operating_days)})` : ''}
              </Text>
            </View>
          ) : null}

          <SectionLabel>Datos generales</SectionLabel>
          <FieldCard
            label="Nombre de la tienda"
            value={form.name}
            onChangeText={update('name')}
            editable={!busy}
            placeholder="Ej. Sucursal Centro"
          />
          <FieldCard
            label="Dirección"
            value={form.address}
            onChangeText={update('address')}
            editable={!busy}
            placeholder="Calle, número y colonia"
          />
          <View style={L.fieldCard}>
            <Text style={L.fieldCardLabel}>Rubro del negocio</Text>
            <TextInput
              accessibilityLabel="Rubro del negocio"
              value={form.category}
              onChangeText={update('category')}
              editable={!busy}
              placeholder="Ej. Abarrotes, Farmacia, Electrónica"
              placeholderTextColor={C.mutedSoft}
              style={L.fieldCardValue}
            />
            <View style={styles.chipWrap}>
              {BUSINESS_CATEGORIES.map((cat) => {
                const active = form.category.trim().toLowerCase() === cat.toLowerCase();
                return (
                  <Pressable
                    key={cat}
                    disabled={busy}
                    onPress={() => update('category')(cat)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <FieldCard
            label="Teléfono de contacto (opcional)"
            value={form.phone}
            onChangeText={update('phone')}
            editable={!busy}
            placeholder="Ej. 664 123 4567"
            keyboardType="phone-pad"
            autoCapitalize="none"
          />
          <FieldCard
            label="Descripción o servicios (opcional)"
            value={form.description}
            onChangeText={update('description')}
            editable={!busy}
            placeholder="Ej. Pagos con tarjeta, envíos a domicilio"
          />

          <SectionLabel>Horario y zona horaria</SectionLabel>
          <View style={L.fieldCard}>
            <Text style={L.fieldCardLabel}>Zona horaria</Text>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => setTzOpen((open) => !open)}
              style={styles.tzTrigger}
            >
              <Text style={L.fieldCardValue}>
                {timezoneOptions.find((z) => z.value === form.timezone)?.label || form.timezone}
              </Text>
              <Text style={styles.tzChevron}>{tzOpen ? '⌃' : '⌄'}</Text>
            </Pressable>
            {tzOpen ? (
              <View style={styles.tzList}>
                {timezoneOptions.map((zone) => {
                  const selected = zone.value === form.timezone;
                  return (
                    <Pressable
                      key={zone.value}
                      onPress={() => { update('timezone')(zone.value); setTzOpen(false); }}
                      style={[styles.tzOption, selected && styles.tzOptionSelected]}
                    >
                      <Text style={[styles.tzOptionText, selected && styles.tzOptionTextSelected]}>
                        {zone.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          <ToggleRow
            label="Cerrar tienda temporalmente (Offline)"
            value={form.is_temporarily_closed}
            onValueChange={update('is_temporarily_closed')}
            disabled={busy}
          />
          <ToggleRow
            label="Usar horario de apertura y cierre"
            value={form.scheduleEnabled}
            onValueChange={update('scheduleEnabled')}
            disabled={busy}
          />

          {form.scheduleEnabled ? (
            <>
              <TimeControl
                label="Hora de apertura"
                value={form.opening_time}
                onChange={update('opening_time')}
                presets={OPEN_PRESETS}
                disabled={busy}
              />
              <TimeControl
                label="Hora de cierre"
                value={form.closing_time}
                onChange={update('closing_time')}
                presets={CLOSE_PRESETS}
                disabled={busy}
              />
              <View style={L.fieldCard}>
                <Text style={L.fieldCardLabel}>Días que abre la tienda</Text>
                <View style={styles.chipWrap}>
                  {WEEKDAYS.map((day) => {
                    const active = form.operating_days.includes(day.id);
                    return (
                      <Pressable
                        key={day.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        disabled={busy}
                        onPress={() => toggleDay(day.id)}
                        style={[styles.dayChip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{day.short}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </>
          ) : (
            <Info>
              Sin horario definido, la tienda solo aparecerá Offline si activas el cierre temporal o si su gateway está desconectado.
            </Info>
          )}

          <SectionLabel>Aforo y capacidad</SectionLabel>
          <FieldCard
            label="Capacidad máxima de personas (opcional)"
            value={form.max_capacity_people}
            onChangeText={update('max_capacity_people')}
            editable={!busy}
            placeholder="Ej. 50"
            keyboardType="number-pad"
            autoCapitalize="none"
          />
          <FieldCard
            label="Aviso de afluencia alta (% de capacidad)"
            value={form.occupancy_near_pct}
            onChangeText={update('occupancy_near_pct')}
            editable={!busy}
            placeholder="80"
            keyboardType="number-pad"
            autoCapitalize="none"
          />

          <Message error={task.error} />
          <Primary tall loading={task.loading} onPress={submit}>
            Guardar información de la tienda
          </Primary>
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 22 },
  bannerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  bannerOpen: { backgroundColor: '#EAF8EE', borderColor: '#1B873F', borderWidth: 1 },
  bannerClosed: { backgroundColor: '#FDE8E8', borderColor: '#EF3340', borderWidth: 1 },
  statusBadge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeOpen: { backgroundColor: '#1B873F' },
  badgeClosed: { backgroundColor: '#EF3340' },
  badgeNeutral: { backgroundColor: C.muted },
  badgeText: { color: C.white, fontSize: 11, fontWeight: '700' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
  },
  dayChip: {
    minWidth: 44,
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
  },
  chipActive: { backgroundColor: C.navy, borderColor: C.navy },
  chipText: { fontSize: 12, fontWeight: '600', color: C.ink },
  chipTextActive: { color: C.white },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  timeInput: { flex: 1, textAlign: 'center', paddingVertical: 6, borderRadius: 10, backgroundColor: C.bg },
  stepperBtn: {
    backgroundColor: C.bg,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  stepperText: { color: C.navy, fontSize: 12, fontWeight: '700' },
  tzTrigger: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 },
  tzChevron: { fontSize: 16, color: C.muted },
  tzList: { marginTop: 10, gap: 6 },
  tzOption: { paddingVertical: 9, paddingHorizontal: 10, borderRadius: 10, backgroundColor: C.bg },
  tzOptionSelected: { backgroundColor: '#8BC9ED' },
  tzOptionText: { fontSize: 13, color: C.ink },
  tzOptionTextSelected: { color: C.navy, fontWeight: '700' },
});
