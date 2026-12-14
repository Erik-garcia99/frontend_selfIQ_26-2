import { useState } from 'react';
import { useDevices } from './DeviceUI';
import { Shell, GuideMetadata, confirmDiscard } from './GuideUI';

// Compatibility with existing edit-device links; the main detail edits inline.
export default function GuideDeviceScreen({ go }) {
  const d = useDevices();
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  return <Shell go={route => { if (!busy) confirmDiscard(dirty, () => go(route)); }} title="Datos de la guía" back="guide" busy={busy}>
    <GuideMetadata device={d.device} onBusy={setBusy} onDirty={setDirty} />
  </Shell>;
}
