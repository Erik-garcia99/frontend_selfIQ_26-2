import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { logsService } from '../../services/logsService';
import DetailsIcon from '../../components/DetailsIcon';
import { CATEGORY_LABEL, SEVERITY_LABEL, logTitle } from '../../utils/logMessages';
import { logStyles as L } from '../../theme/logs';
import {
  LogsPage, LogsCard, LogsNotice, LogsAction, LogsField, LogsChoices,
  LogsLoading, LogsEmpty, LogsEntry, LogsPager, LogsSheet,
} from './LogsUI';

const PAGE_SIZE = 8;
const EMPTY = { from: '', to: '', category: '', severity: '', nodeId: '' };
const CATEGORY_OPTIONS = [['', 'Todas'], ['configuration', 'Cambios'], ['alert', 'Avisos'],
  ['security', 'Seguridad'], ['access', 'Accesos'], ['error', 'Errores']];
const SEVERITY_OPTIONS = [['', 'Todas'], ['info', 'Información'], ['warning', 'Atención'], ['critical', 'Crítico']];

// El backend guarda created_at en UTC; si el filtro usara `Z`, un evento de
// las 21:00 locales (PST) caería en el día siguiente y no aparecería.
function localOffset() {
  const minutes = -new Date().getTimezoneOffset();
  const sign = minutes >= 0 ? '+' : '-';
  const absolute = Math.abs(minutes);
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0');
  const rest = String(absolute % 60).padStart(2, '0');
  return `${sign}${hours}:${rest}`;
}

const asSince = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value)
  ? `${value}T00:00:00${localOffset()}` : '';
const asUntil = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value)
  ? `${value}T23:59:59${localOffset()}` : '';
const formatDate = (value) => {
  if (!value) return 'Sin fecha';
  try { return new Date(value).toLocaleString(); } catch { return String(value); }
};

export default function LogsScreen({ go }) {
  const { accessToken } = useAuth();
  const d = useDevices();
  // sudo/y usuarios sin branch_id fijo usan la sucursal seleccionada en el
  // selector de la app, igual que el resto de pantallas.
  const branchId = d.branchId;
  const [filters, setFilters] = useState(EMPTY);   // lo que el usuario escribe
  const [applied, setApplied] = useState(EMPTY);   // lo que efectivamente se consultó
  const [token, setToken] = useState(0);           // recarga explícita
  const [items, setItems] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [csv, setCsv] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // La página pertenece a una tienda: al cambiarla se vuelve a la primera sin
  // un efecto que provoque consultas intermedias de la tienda anterior.
  const [pager, setPager] = useState({ branchId: '', page: 1 });
  const page = pager.branchId === branchId ? pager.page : 1;
  const goToPage = (next) => setPager({ branchId, page: Math.max(1, next) });

  const activeFilters = (source) => ({
    since: asSince(source.from), until: asUntil(source.to),
    category: source.category || undefined,
    severity: source.severity || undefined,
    nodeId: source.nodeId || undefined,
  });

  const change = (key) => (value) => setFilters((previous) => ({ ...previous, [key]: value.trim() }));

  // Solo cambia `applied` cuando la persona pulsa Aplicar/Ver todo. Escribir en
  // los campos no dispara red ni re-render de la lista (no cierra el teclado).
  function search(next = filters) {
    setApplied({ ...next });
    setPager({ branchId, page: 1 });
    setToken((value) => value + 1);
  }

  function showAll() {
    setFilters(EMPTY);
    search(EMPTY);
  }

  const load = useCallback(async () => {
    if (!branchId) {
      setItems([]); setHasMore(false); setError(''); setLoading(false);
      return;
    }
    setLoading(true); setError('');
    try {
      const result = await logsService.list({ branchId, accessToken,
        filters: activeFilters(applied), offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE });
      setItems(result.items);
      setHasMore(Boolean(result.has_more));
    } catch (failure) {
      setError(failure.message || 'No pudimos cargar el historial.');
    } finally { setLoading(false); }
  }, [branchId, accessToken, applied, page]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load, token]);

  async function exportCsv() {
    if (!branchId) return;
    setError('');
    try {
      const text = await logsService.exportText({ branchId, accessToken,
        filters: activeFilters(applied) });
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url; link.download = 'historial.csv'; link.click();
        URL.revokeObjectURL(url);
      } else {
        setCsv(text);
      }
    } catch (failure) {
      setError(failure.message || 'No pudimos descargar el historial.');
    }
  }

  function filterNode(nodeId) {
    const onlyNode = { ...EMPTY, nodeId: String(nodeId) };
    setFilters(onlyNode);
    setFiltersOpen(true);
    search(onlyNode);
  }

  const appliedCount = Object.values(applied).filter(Boolean).length;

  return <LogsPage go={go} busy={loading}>
    {!branchId ? <LogsNotice title="Elige una tienda">
      Usa el selector de arriba para consultar su historial.
    </LogsNotice> : null}

    {error ? <>
      <LogsNotice tone="error" title="No pudimos consultar el historial">{error}</LogsNotice>
      <LogsAction secondary onPress={() => search(applied)}>Reintentar</LogsAction>
    </> : null}

    <LogsCard>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: filtersOpen }}
        onPress={() => setFiltersOpen((open) => !open)}
        style={({ pressed }) => [L.filterToggle, pressed && L.pressed]}>
        <Text style={L.filterToggleText}>{filtersOpen ? 'Ocultar filtros' : 'Filtrar historial'}</Text>
        {appliedCount ? <Text style={L.filterCount}>{appliedCount}</Text> : <DetailsIcon />}
      </Pressable>
      {filtersOpen ? <>
        <View style={L.inputRow}>
          <LogsField style={L.inputHalf} label="Desde" value={filters.from}
            onChangeText={change('from')} placeholder="AAAA-MM-DD" hint="Año-mes-día" editable={!loading} />
          <LogsField style={L.inputHalf} label="Hasta" value={filters.to}
            onChangeText={change('to')} placeholder="AAAA-MM-DD" hint="Año-mes-día" editable={!loading} />
        </View>
        <LogsChoices label="Categoría" options={CATEGORY_OPTIONS} value={filters.category}
          onChange={change('category')} disabled={loading} />
        <LogsChoices label="Importancia" options={SEVERITY_OPTIONS} value={filters.severity}
          onChange={change('severity')} disabled={loading} />
        <LogsField label="Código del equipo (opcional)" value={filters.nodeId}
          onChangeText={change('nodeId')} placeholder="Solo si lo conoces" editable={!loading}
          hint="Filtra los cambios de un equipo concreto." />
        <View style={L.actions}>
          <LogsAction onPress={() => search()} loading={loading} disabled={loading}>Aplicar filtros</LogsAction>
          <LogsAction secondary disabled={loading} onPress={showAll}>Ver todo el historial</LogsAction>
          <LogsAction secondary disabled={loading || !branchId} onPress={exportCsv}>Descargar historial</LogsAction>
        </View>
      </> : null}
    </LogsCard>

    {loading && items.length === 0 ? <LogsCard>
      <LogsLoading>Consultando el historial…</LogsLoading>
    </LogsCard> : null}

    {!loading && !error && branchId && items.length === 0 ? <LogsCard>
      <LogsEmpty title="No hay registros con esos filtros.">
        Prueba otro rango de fechas o quita los filtros.
      </LogsEmpty>
      <LogsAction secondary onPress={showAll}>Ver todo el historial</LogsAction>
    </LogsCard> : null}

    {items.length ? <View style={L.list}>
      {items.map((item, index) => <LogsEntry key={String(item.id)} first={index === 0}
        date={formatDate(item.created_at)}
        title={logTitle(item)}
        category={CATEGORY_LABEL[item.category] || item.category}
        severity={item.severity && item.severity !== 'info'
          ? SEVERITY_LABEL[item.severity] || item.severity : ''}
        node={Boolean(item.node_id)}
        onNode={() => filterNode(item.node_id)} />)}
    </View> : null}

    {(items.length > 0 || page > 1) ? <LogsPager page={page} hasMore={hasMore}
      loading={loading} onChange={goToPage} /> : null}

    <LogsSheet visible={Boolean(csv)} title="Historial descargable" text={csv || ''}
      onClose={() => setCsv(null)} />
  </LogsPage>;
}
