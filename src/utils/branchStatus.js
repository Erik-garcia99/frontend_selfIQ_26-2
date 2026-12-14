export const WEEKDAYS = [
  { id: 1, short: 'Lun', name: 'Lunes' },
  { id: 2, short: 'Mar', name: 'Martes' },
  { id: 3, short: 'Mié', name: 'Miércoles' },
  { id: 4, short: 'Jue', name: 'Jueves' },
  { id: 5, short: 'Vie', name: 'Viernes' },
  { id: 6, short: 'Sáb', name: 'Sábado' },
  { id: 7, short: 'Dom', name: 'Domingo' },
];

export const BUSINESS_CATEGORIES = [
  'Abarrotes',
  'Supermercado',
  'Farmacia',
  'Electrónica',
  'Ropa y calzado',
  'Ferretería',
  'Cafetería',
  'Papelería',
  'General',
];

const WEEKDAY_MAP = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTime24(value) {
  return typeof value === 'string' && TIME_RE.test(value.trim());
}

export function timeToMinutes(value) {
  if (!isValidTime24(value)) return null;
  const [, hh, mm] = TIME_RE.exec(value.trim());
  return Number(hh) * 60 + Number(mm);
}

export function minutesToTime(totalMinutes) {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function shiftTimeMinutes(value, deltaMinutes, fallback = '09:00') {
  const base = timeToMinutes(value);
  return minutesToTime((base === null ? timeToMinutes(fallback) : base) + deltaMinutes);
}

export function formatScheduleRange(branch) {
  if (!branch?.opening_time || !branch?.closing_time) return 'Sin horario';
  return `${branch.opening_time} - ${branch.closing_time}`;
}

export function formatOperatingDays(days) {
  const list = Array.isArray(days) && days.length ? [...new Set(days)].sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7];
  if (list.length === 7) return 'Todos los días';
  if (list.join(',') === '1,2,3,4,5') return 'Lun a Vie';
  if (list.join(',') === '1,2,3,4,5,6') return 'Lun a Sáb';
  return list.map((id) => WEEKDAYS.find((d) => d.id === id)?.short).filter(Boolean).join(', ');
}

function localTimeParts(timeZone, now = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || 'America/Tijuana',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = Object.fromEntries(formatter.formatToParts(now).map((p) => [p.type, p.value]));
    const weekday = WEEKDAY_MAP[parts.weekday] || 1;
    const hour = Number(parts.hour) % 24;
    const minute = Number(parts.minute);
    return { weekday, minutes: hour * 60 + minute };
  } catch {
    return null;
  }
}

export function evaluateBranchScheduleClient(branch, now = new Date()) {
  if (branch?.is_temporarily_closed) {
    return { isOpen: false, status: 'temporarily_closed', label: 'Cerrado temporalmente' };
  }
  const openMin = timeToMinutes(branch?.opening_time);
  const closeMin = timeToMinutes(branch?.closing_time);
  if (openMin === null || closeMin === null) {
    return { isOpen: null, status: 'unconfigured', label: 'Sin horario configurado' };
  }
  if (openMin === closeMin) {
    return { isOpen: null, status: 'invalid', label: 'Apertura y cierre no pueden ser iguales' };
  }
  const parts = localTimeParts(branch?.timezone, now);
  if (!parts) {
    return { isOpen: null, status: 'unknown', label: 'Zona horaria no disponible' };
  }
  const days = Array.isArray(branch?.operating_days) && branch.operating_days.length
    ? branch.operating_days
    : [1, 2, 3, 4, 5, 6, 7];
  let isOpen = false;
  if (openMin < closeMin) {
    isOpen = days.includes(parts.weekday) && parts.minutes >= openMin && parts.minutes < closeMin;
  } else {
    const prevDay = parts.weekday === 1 ? 7 : parts.weekday - 1;
    isOpen = (days.includes(parts.weekday) && parts.minutes >= openMin)
      || (days.includes(prevDay) && parts.minutes < closeMin);
  }
  return {
    isOpen,
    status: isOpen ? 'open' : 'closed',
    label: isOpen ? 'Abierto (Online)' : 'Cerrado · Fuera de horario (Offline)',
  };
}

// El horario de la tienda no depende de la conexión de su equipo principal.
export function branchOpeningStatus(branch, { loading = false, error = '' } = {}) {
  if (error) return { tone: 'neutral', label: 'Sin información', detail: 'No se pudo actualizar' };
  if (loading) return { tone: 'neutral', label: 'Consultando…', detail: 'Consultando…' };
  if (!branch) return { tone: 'neutral', label: 'Sin información', detail: 'Sin información' };
  if (branch.is_temporarily_closed || branch.schedule_status === 'temporarily_closed') {
    return { tone: 'closed', label: 'Cerrada', detail: 'Cerrada temporalmente' };
  }
  const range = isValidTime24(branch.opening_time) && isValidTime24(branch.closing_time)
    ? ` · ${branch.opening_time} - ${branch.closing_time}` : '';
  if (branch.is_open === false || branch.schedule_status === 'closed') {
    return { tone: 'closed', label: 'Cerrada', detail: `Cerrada · Fuera de horario${range}` };
  }
  if (branch.is_open === true || branch.schedule_status === 'open') {
    return { tone: 'open', label: 'Abierta', detail: `Abierta${range}` };
  }
  if (branch.schedule_status === 'unconfigured') {
    return { tone: 'neutral', label: 'Sin horario', detail: 'Sin horario configurado' };
  }
  return { tone: 'neutral', label: 'Sin información', detail: 'Horario por confirmar' };
}

export function branchStaffStatus(branch) {
  if (!branch) return { online: false, triggerText: 'Offline', detailText: 'Offline', badgeText: 'Offline' };
  if (branch.is_temporarily_closed || branch.schedule_status === 'temporarily_closed') {
    return {
      online: false,
      triggerText: 'Offline',
      detailText: 'Offline · Cerrado temporalmente',
      badgeText: 'Cerrado',
    };
  }
  if (branch.is_open === false || branch.schedule_status === 'closed') {
    const range = branch.opening_time && branch.closing_time ? ` (${branch.opening_time} - ${branch.closing_time})` : '';
    return {
      online: false,
      triggerText: 'Offline',
      detailText: `Offline · Fuera de horario${range}`,
      badgeText: 'Cerrado',
    };
  }
  if (branch.is_online) {
    const range = branch.opening_time && branch.closing_time ? ` (${branch.opening_time} - ${branch.closing_time})` : '';
    return {
      online: true,
      triggerText: 'Online',
      detailText: branch.is_open ? `Online · Abierto${range}` : 'Online',
      badgeText: branch.is_open ? 'Abierto' : 'Online',
    };
  }
  return {
    online: false,
    triggerText: 'Offline',
    detailText: branch.is_open ? 'Abierto · Gateway offline' : 'Offline',
    badgeText: branch.is_open ? 'Sin gateway' : 'Offline',
  };
}

export function branchCustomerStatus(branch) {
  if (!branch) {
    return { online: false, label: 'Sin sucursal', pill: 'Sin datos', tone: 'neutral' };
  }
  if (branch.is_temporarily_closed || branch.schedule_status === 'temporarily_closed') {
    return {
      online: false,
      label: 'Offline · Cerrado temporalmente',
      pill: 'Cerrado',
      tone: 'closed',
    };
  }
  if (branch.is_open === false || branch.schedule_status === 'closed') {
    const range = formatScheduleRange(branch);
    return {
      online: false,
      label: range === 'Sin horario' ? 'Offline · Fuera de horario' : `Offline · Fuera de horario (${range})`,
      pill: 'Cerrado',
      tone: 'closed',
    };
  }
  if (branch.is_open === true || branch.schedule_status === 'open') {
    const range = formatScheduleRange(branch);
    return {
      online: true,
      label: range === 'Sin horario' ? 'Online · Abierto' : `Online · Abierto (${range})`,
      pill: 'Online',
      tone: 'open',
    };
  }
  return {
    online: true,
    label: 'Horario por confirmar',
    pill: 'Disponible',
    tone: 'neutral',
  };
}
