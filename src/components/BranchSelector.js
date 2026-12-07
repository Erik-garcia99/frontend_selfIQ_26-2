import { Keyboard, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useState } from 'react';
import { branchSwitcherStyles as S } from '../theme/branchSwitcher';
import { branchOpeningStatus } from '../utils/branchStatus';
import { homeStyles as H } from '../theme/home';
import ChevronDownIcon from './ChevronDownIcon';

function StatusDot({ tone }) {
  return <View accessible={false} style={[S.dot, tone === 'open' ? S.dotOnline : tone === 'closed' ? S.dotOffline : S.dotUnknown]} />;
}

// Presentación común: no conoce roles, servicios ni DeviceContext.
// Cada perfil entrega únicamente las sucursales que su API le permite consultar.
export default function BranchSelector({
  appearance, branchId, branches = [], selectBranch, loadingBranches = false,
  branchError = '', reloadBranches, disabled = false,
}) {
  const home = appearance === 'home';
  const [open, setOpen] = useState(false);
  const current = branches.find(branch => branch.id === branchId);
  const queryState = { loading: loadingBranches, error: branchError };
  const currentStatus = branchOpeningStatus(current, queryState);
  const statusStyle = status => status.tone === 'closed' ? S.offlineText : status.tone === 'neutral' ? S.unknownText : null;
  const blocked = disabled || loadingBranches || !!branchError;
  const close = () => setOpen(false);

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Cambiar de tienda"
      accessibilityHint={`Sucursal actual: ${current?.name || 'Sin sucursal'}`}
      accessibilityState={{ expanded: open, disabled }} disabled={disabled}
      onPress={() => { Keyboard.dismiss(); reloadBranches?.(); setOpen(true); }}
      style={({ pressed }) => [S.trigger, home && H.branchTrigger, disabled && S.disabled, pressed && S.pressed]}>
      <Text style={home ? H.branchName : S.triggerName}>{loadingBranches ? 'Cargando…' : current?.name || 'Sin sucursal'}</Text>
      {!home && current ? <><StatusDot tone={currentStatus.tone} /><Text style={[S.triggerStatus, statusStyle(currentStatus)]}>{currentStatus.label}</Text></> : null}
      <ChevronDownIcon />
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={S.backdrop} onPress={close} accessible={false}>
        <Pressable style={S.menu} onPress={event => event.stopPropagation()} accessible={false} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={S.menuTitle}>Cambiar sucursal</Text>
          <ScrollView keyboardShouldPersistTaps="handled" style={S.options}>
            {loadingBranches ? <Text accessibilityLiveRegion="polite" style={S.empty}>Consultando sucursales…</Text> : null}
            {branchError ? <View style={S.errorBox}>
              <Text style={S.errorText}>No pudimos consultar las tiendas.</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Reintentar sucursales"
                onPress={reloadBranches} style={S.control}><Text style={S.retry}>Reintentar</Text></Pressable>
            </View> : null}
            {!branchError && !branches.length && !loadingBranches ? <Text style={S.empty}>No hay sucursales disponibles.</Text> : null}
            {branches.map(branch => {
              const selected = branch.id === branchId;
              const status = branchOpeningStatus(branch, queryState);
              return <Pressable key={branch.id} accessibilityRole="button" accessibilityLabel={branch.name}
                accessibilityState={{ selected, disabled: blocked }} disabled={blocked}
                onPress={() => { if (!blocked && selectBranch?.(branch.id) !== false) close(); }}
                style={[S.option, selected && S.optionSelected, blocked && S.disabled]}>
                <View style={S.optionTextWrap}>
                  <Text style={[S.optionName, selected && S.optionNameSelected]}>{branch.name}</Text>
                  <View style={S.statusRow}><StatusDot tone={status.tone} /><Text style={[S.optionStatus, statusStyle(status)]}>{status.detail}</Text></View>
                </View>
                {selected ? <Text accessibilityLabel="Sucursal elegida" style={S.check}>✓</Text> : null}
              </Pressable>;
            })}
          </ScrollView>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar lista de tiendas" onPress={close} style={S.control}>
            <Text style={S.retry}>Cerrar</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  </>;
}
