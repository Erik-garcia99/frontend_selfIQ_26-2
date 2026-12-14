import { useRef, useState } from 'react';
import { useDevices } from './DeviceUI';
import { CameraPage, CameraAction, CameraError, CameraNotice } from './CameraUI';
import { DeviceField } from './DevicesUI';

export default function CameraEditScreen({ go }) {
  const d = useDevices();
  const [name, setName] = useState(d.device?.name || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const saving = useRef(false);
  async function save() {
    if (saving.current || !d.device?.id || !name.trim()) return;
    saving.current = true; setBusy(true); setError(''); setSaved(false);
    try {
      const result = await d.mutate('updateDevice', { deviceId: d.device.id, name: name.trim() });
      if (result?.id !== d.device.id) throw new Error('not_confirmed');
      d.selectDevice(result);
      d.setResult(result);
      setSaved(true);
    } catch {
      setError('No pudimos confirmar los cambios. Intenta de nuevo.');
    } finally { saving.current = false; setBusy(false); }
  }
  return <CameraPage go={go} title="Nombre de la cámara" back="camera-detail" busy={busy}>
    <DeviceField label="Nombre" value={name} maxLength={120} editable={!busy} onChangeText={value => { setName(value); setSaved(false); }} />
    <CameraError message={error} />
    {saved ? <CameraNotice title="Cambios guardados" /> : null}
    <CameraAction loading={busy} loadingLabel="Guardando…" disabled={!d.device?.id || !name.trim()} onPress={save}>Guardar</CameraAction>
    <CameraAction variant="light" disabled={busy} onPress={() => go('camera-detail')}>{saved ? 'Ver cámara' : 'Cancelar'}</CameraAction>
  </CameraPage>;
}
