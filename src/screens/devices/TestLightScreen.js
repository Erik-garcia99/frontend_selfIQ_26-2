import { useState } from 'react';
import { useDevices } from './DeviceUI';
import { Shell, LightTest } from './GuideUI';

// Compatibilidad con entradas antiguas; Editar luz ya incluye esta prueba.
export default function TestLightScreen({ go }) {
  const d = useDevices();
  const [busy, setBusy] = useState(false);
  return <Shell go={go} title="Probar luz" back={d.draft.mode === 'add' ? 'add-light' : 'edit-light'} busy={busy}>
    <LightTest channel={d.draft.channel} onBusy={setBusy} />
  </Shell>;
}
