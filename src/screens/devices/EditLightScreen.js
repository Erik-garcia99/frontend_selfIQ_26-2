import { useRef, useState } from 'react';
import { useData, useDevices } from './DeviceUI';
import { Shell, Copy, ErrorNotice, LoadState, FieldCard, Primary, Info, SectionLabel, LightTest, confirmDiscard } from './GuideUI';
import { validLight } from '../../services/deviceService';
import { guideControlError } from './guideControl';

export default function EditLightScreen({ go: navigate }) {
  const d = useDevices();
  const guide = useData('getGuide', { deviceId: d.device?.id });
  const shelves = useData('listShelves');
  const [confirmed, setConfirmed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const lock = useRef(false);
  const original = confirmed || guide.data?.lights?.find(light => light.id === d.draft.id);
  const dirty = !!original && d.draft.name?.trim() !== original.name?.trim();
  const ready = !guide.loading && !guide.error && !shelves.loading && !shelves.error && !!original;
  const valid = ready && validLight({ ...d.draft, shelfId: original.shelfId }) && d.draft.channel === original.channel;
  function leave(route, params) {
    if (lock.current || testing) return;
    confirmDiscard(dirty, () => navigate(route, params));
  }
  async function save() {
    if (lock.current || testing || !valid || !dirty) return;
    lock.current = true; setBusy(true); setError(''); setSaved(false);
    try {
      const result = await d.mutate('updateLight', { deviceId: d.device.id, lightId: original.id, name: d.draft.name.trim(), shelfId: original.shelfId, channel: original.channel });
      if (result?.id !== original.id || result.channel !== original.channel || !result.name?.trim() || result.shelfId !== original.shelfId) throw new Error('not_confirmed');
      setConfirmed(result); d.setDraft({ ...result, mode: 'edit' }); d.setResult(result); setSaved(true);
    } catch (failure) { setError(guideControlError(failure)); }
    finally { lock.current = false; setBusy(false); }
  }
  return <Shell go={leave} title={original?.channel != null ? `LED ${original.channel + 1}` : 'Editar luz'} back="guide" busy={busy || testing}>
    <LoadState state={guide}><LoadState state={shelves}>
      {!original ? <Info title="No encontramos esta luz">Vuelve a la guía y elige una luz.</Info> : <>
        <FieldCard label="Nombre de la luz" value={d.draft.name || ''} editable={!busy && !testing}
          onChangeText={name => { d.setDraft({ ...d.draft, name }); setSaved(false); }} />
        <SectionLabel>Estante</SectionLabel>
        <Copy>{original.shelfName || (shelves.data || []).find(shelf => shelf.id === original.shelfId)?.name || 'Estante asociado'}</Copy>
        <Primary variant="light" disabled={busy || testing}
          onPress={() => leave('shelves', { shelfId: original.shelfId })}>Cambiar estante en Estantes</Primary>
        <LightTest channel={original.channel} onBusy={setTesting} disabled={busy} />
        <ErrorNotice message={error} />
        {saved ? <Copy>Cambios guardados</Copy> : null}
        <Primary loading={busy} loadingLabel="Guardando…" disabled={!valid || !dirty || testing} onPress={save}>Guardar cambios</Primary>
        <Primary variant="light" disabled={busy || testing} onPress={() => leave('guide')}>Volver a la guía</Primary>
      </>}
    </LoadState></LoadState>
  </Shell>;
}
