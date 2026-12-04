import { Modal, Pressable, Text, View } from 'react-native';
import { useMemo, useState } from 'react';
import { useDevices } from '../context/DeviceContext';
import { branchSwitcherStyles as S } from '../theme/branchSwitcher';
import { branchOpeningStatus } from '../utils/branchStatus';
import { homeStyles as H } from '../theme/home';

function StatusDot({ tone }) {
  return <View style={[S.dot, tone === 'open' ? S.dotOnline : tone === 'closed' ? S.dotOffline : S.dotUnknown]} />;
}

export default function BranchSwitcher({ appearance } = {}) {
  const home = appearance === 'home';
  const { branchId, branches, selectBranch, loadingBranches, branchError, reloadBranches } = useDevices();
  const [open, setOpen] = useState(false);
  const current = useMemo(() => branches.find((branch) => branch.id === branchId) || branches[0], [branches, branchId]);
  const queryState = { loading: loadingBranches, error: branchError };
  const currentStatus = branchOpeningStatus(current, queryState);
  const statusStyle = status => status.tone === 'closed' ? S.offlineText : status.tone === 'neutral' ? S.unknownText : null;

  return <>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Sucursal actual: ${current?.name || 'Sin sucursal'}. Cambiar sucursal`}
      onPress={() => { reloadBranches(); setOpen(true); }}
      style={({ pressed }) => [S.trigger, home && H.branchTrigger, pressed && S.pressed]}
    >
      <Text numberOfLines={1} style={home ? H.branchName : S.triggerName}>{loadingBranches ? 'Cargando…' : current?.name || 'Sin sucursal'}</Text>
      {!home && current ? <><StatusDot tone={currentStatus.tone} /><Text style={[S.triggerStatus, statusStyle(currentStatus)]}>{currentStatus.label}</Text></> : null}
      <Text style={S.chevron}>⌄</Text>
    </Pressable>

    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <Pressable style={S.backdrop} onPress={() => setOpen(false)}>
        <Pressable style={S.menu} onPress={(event) => event.stopPropagation()}>
          <Text style={S.menuTitle}>Cambiar sucursal</Text>
          {branchError ? <View style={S.errorBox}><Text style={S.errorText}>No pudimos consultar las tiendas.</Text><Pressable onPress={reloadBranches}><Text style={S.retry}>Reintentar</Text></Pressable></View> : null}
          {!branchError && branches.length === 0 && !loadingBranches ? <Text style={S.empty}>No hay sucursales disponibles.</Text> : null}
          {branches.map((branch) => {
            const selected = branch.id === branchId;
            const status = branchOpeningStatus(branch, queryState);
            return <Pressable key={branch.id} onPress={() => { selectBranch(branch.id); setOpen(false); }} style={[S.option, selected && S.optionSelected]}>
              <View style={S.optionTextWrap}>
                <Text numberOfLines={1} style={[S.optionName, selected && S.optionNameSelected]}>{branch.name}</Text>
                <View style={S.statusRow}><StatusDot tone={status.tone} /><Text style={[S.optionStatus, statusStyle(status)]}>{status.detail}</Text></View>
              </View>
              {selected ? <Text style={S.check}>✓</Text> : null}
            </Pressable>;
          })}
        </Pressable>
      </Pressable>
    </Modal>
  </>;
}
