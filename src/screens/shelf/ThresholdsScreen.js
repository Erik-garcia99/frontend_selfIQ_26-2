import { useCallback, useEffect, useState } from 'react';
import { ThresholdCard, ThresholdsPage } from './ThresholdsUI';
import { ShelfStatesAction, ShelfStatesNotice } from './ShelfStatesUI';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { listRoiConfigs, saveRoiConfig } from '../../services/physicalConfigService';
import { getShelfStates } from '../../services/roiStateService';
import { canManage } from '../../utils/validation';
import { validateThresholds } from '../../utils/thresholdValidation';

function draftsFrom(items) {
  const result = {};
  for (const item of items) {
    const c = item.config;
    result[item.roi_id] = {
      empty: String(c.threshold_empty_pct),
      low: String(c.threshold_low_pct),
      medium: String(c.threshold_medium_pct),
      samples: String(c.confirm_samples),
    };
  }
  return result;
}

export default function ThresholdsScreen({ go }) {
  const { user, accessToken } = useAuth();
  const { branchId } = useDevices();
  const editable = canManage(user);
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!branchId || !accessToken) {
      setItems([]);
      setDrafts({});
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const states = await getShelfStates(accessToken, branchId);
      const products = [...new Set(states.map(s => s.product_id).filter(Boolean))];
      const configs = (await Promise.all(products.map(id => listRoiConfigs(accessToken, branchId, id)))).flat();
      const byRoi = new Map(configs.map(c => [c.id, c]));
      const found = states.filter(s => byRoi.has(s.roi_id)).map(s => ({
        ...s, config: byRoi.get(s.roi_id).config,
      }));
      setItems(found);
      setDrafts(draftsFrom(found));
    } catch (failure) {
      setError(failure.message || 'No se pudieron cargar los umbrales.');
    } finally {
      setLoading(false);
    }
  }, [branchId, accessToken]);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => { if (alive) void load(); });
    return () => { alive = false; };
  }, [load]);

  const change = (roiId, field, text) => setDrafts(previous => ({
    ...previous, [roiId]: { ...(previous[roiId] || {}), [field]: text },
  }));

  const save = async (item) => {
    if (!editable || saving || loading) return;
    setMessage('');
    setError('');
    const result = validateThresholds(drafts[item.roi_id] || {});
    if (result.error) { setError(result.error); return; }
    setSaving(item.roi_id);
    try {
      await saveRoiConfig(accessToken, branchId, item.roi_id, {
        base_version: Number(item.config.version),
        expected_product_id: item.product_id,
        visual_capacity_units: item.config.visual_capacity_units ?? null,
        threshold_empty_pct: result.values.empty,
        threshold_low_pct: result.values.low,
        threshold_medium_pct: result.values.medium,
        confirm_samples: result.values.samples,
        virtual_slots_enabled: Boolean(item.config.virtual_slots_enabled),
        slots_rows: item.config.slots_rows ?? null,
        slots_cols: item.config.slots_cols ?? null,
      });
      setMessage('Guardado en el sistema. Esto todavía no se aplica a la cámara.');
      await load();
    } catch (failure) {
      if (failure.status === 409) {
        setError('Otra persona modificó la configuración. Recarga antes de guardar.');
        await load();
      } else {
        setError(failure.message || 'No se pudo guardar la configuración.');
      }
    } finally {
      setSaving(null);
    }
  };

  return <ThresholdsPage go={go} busy={Boolean(saving)}>
    {!branchId ? <ShelfStatesNotice title="Elige una tienda">Selecciona una tienda desde Ocupación por cámara para ajustar sus umbrales.</ShelfStatesNotice> : null}
    {!editable ? <ShelfStatesNotice title="Sin permisos">Tu rol puede consultar estados, pero no ajustar umbrales.</ShelfStatesNotice> : null}
    {message ? <ShelfStatesNotice title="Resultado">{message}</ShelfStatesNotice> : null}
    {error ? <ShelfStatesNotice tone="error" title="Revisa esto">{error}</ShelfStatesNotice> : null}
    {loading ? <ShelfStatesNotice title="Cargando">Consultando la configuración guardada…</ShelfStatesNotice> : null}
    <ShelfStatesNotice title="Cómo se guardan los cambios">Los umbrales se guardan en el sistema. Esto todavía no se aplica a la cámara.</ShelfStatesNotice>
    {items.map(item => <ThresholdCard key={item.roi_id} item={item}
      draft={drafts[item.roi_id] || {}} editable={editable} busy={loading || Boolean(saving)}
      saving={saving === item.roi_id} onChange={(field, text) => change(item.roi_id, field, text)}
      onSave={() => save(item)} />)}
    {!loading && !error && branchId && items.length === 0 ? <ShelfStatesNotice title="Sin zonas">Configura una zona y su producto antes de ajustar umbrales.</ShelfStatesNotice> : null}
    {error && branchId ? <ShelfStatesAction secondary onPress={load} disabled={Boolean(saving)}
      loading={loading} loadingLabel="Recargando…">Recargar configuración</ShelfStatesAction> : null}
  </ThresholdsPage>;
}
