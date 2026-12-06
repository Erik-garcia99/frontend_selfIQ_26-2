import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useData, useDevices, deviceLabel, statusLabel } from './DeviceUI';
import { Shell, Copy, LoadState, Primary, Info, SectionLabel, GuideMetadata, Status, confirmDiscard } from './GuideUI';
import DetailsIcon from '../../components/DetailsIcon';
import { guideStyles as G } from '../../theme/guide';
import { shelvesStyles as S } from '../../theme/shelves';

export default function GuideNodeScreen({ go: navigate }) {
  const d = useDevices();
  const device = d.device;
  const lightsState = useData('getGuide', { deviceId: device?.id });
  const channelsState = useData('listLightChannels', { deviceId: device?.id });
  const associations = useData('listGuideAssociations');
  const lights = lightsState.data?.lights || [];
  const rows = associations.data || [];
  const channels = channelsState.data || [];
  const [expanded, setExpanded] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const ready = [lightsState, channelsState, associations].every(state => !state.loading && !state.error);
  const configured = channels.filter(channel => lights.some(light => light.channel === channel.id));
  const assigned = configured.filter(channel => {
    const light = lights.find(item => item.channel === channel.id);
    return rows.some(row => row.guidePointId === light.id);
  });

  function configure(channel) {
    go('add-light', undefined, () => d.setDraft({ name: `Luz ${channel.id + 1}`, shelfId: null, channel: channel.id, mode: 'add' }));
  }
  function go(route, params, prepare) {
    if (busy) return;
    confirmDiscard(dirty, () => { prepare?.(); navigate(route, params); });
  }

  return <Shell go={go} title={deviceLabel(device)} back="registered-devices" busy={busy}>
    {!device?.id ? <Info title="Selecciona una guía" /> : <>
    <LoadState state={lightsState}>
      <Status label={statusLabel(lightsState.data)} offline={lightsState.data?.online === false} />
    </LoadState>
    <Primary disabled={!ready || !assigned.length || busy} onPress={() => go('test-product-light', undefined, () => {
      d.setDraft({ controlNodeId: device.id, controlBack: 'guide' });
    })}>Control de LED · ON / OFF</Primary>
    <LoadState state={channelsState}><LoadState state={lightsState}><LoadState state={associations}>
      <SectionLabel>Luces</SectionLabel>
      <Copy>{`${channels.length} ${channels.some(channel => channel.declared === false) ? 'canales previstos' : 'LED'} · ${assigned.length} con producto`}</Copy>
      {channels.some(channel => channel.declared === false) &&
        <Status warning label="La guía aún no confirmó sus canales." />}
      {channels.map(channel => {
        const light = lights.find(item => item.channel === channel.id);
        const products = light ? rows.filter(row => row.guidePointId === light.id) : [];
        const open = expanded === channel.id;
        return <View key={channel.id} style={G.channel}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Ver LED ${channel.id + 1}`} disabled={busy}
            accessibilityState={{ expanded: open }} onPress={() => setExpanded(open ? null : channel.id)}
            style={({ pressed }) => [G.channelHead, pressed && S.pressed]}>
            <View style={G.body}>
              <Text style={G.title}>{`LED ${channel.id + 1}${light?.name ? ` · ${light.name}` : ''}`}</Text>
              <Text style={G.copy}>{!light ? 'Sin configurar' : products.length ? products.map(row => row.productName).join(', ') : 'Sin producto'}</Text>
              {light?.shelfName ? <Text style={G.copy}>{light.shelfName}</Text> : null}
            </View>
            <DetailsIcon />
          </Pressable>
          {open ? <View style={G.channelActions}>{light ? <>
            <Primary variant="light" onPress={() => {
              go('shelves', light.shelfId ? { shelfId: light.shelfId } : undefined, () => {
                if (light.shelfId) d.setDraft({ shelfId: light.shelfId });
              });
            }}>
              {products.length ? 'Cambiar producto en la repisa' : 'Asignar producto en la repisa'}
            </Primary>
            <Primary variant="light" onPress={() => go('edit-light', undefined, () => d.setDraft({ ...light, mode: 'edit' }))}>Editar luz</Primary>
          </> : <Primary disabled={!channel.available} onPress={() => configure(channel)}>Configurar LED {channel.id + 1}</Primary>}</View> : null}
        </View>;
      })}
      {!channels.length ? <Info title="No hay luces disponibles" /> : null}
    </LoadState></LoadState></LoadState>
    <GuideMetadata key={`${d.branchId}:${device.id}`} device={device} onBusy={setBusy} onDirty={setDirty} />
    <Primary variant="danger" disabled={busy} onPress={() => go('delete-device')}>Eliminar guía</Primary>
    </>}
  </Shell>;
}
