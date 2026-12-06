import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useData } from './DeviceUI';
import { useRoiOccupancy } from '../../utils/useRoiOccupancy.js';
import { roiOccupancyPresentation } from '../../utils/roiOccupancy.js';
import { homeTokens as T } from '../../theme/home';
import { cameraStyles as styles } from '../../theme/camera';
import { DevicesAction, DevicesNotice } from './DevicesUI';
import NoReading from '../../components/NoReading';
import CloudOffIcon from '../../components/CloudOffIcon';
import ArrowUpRight from '../../components/ArrowUpRight';

function RoiOccupancyCard({ branchId, roi, accessToken, cameraOnline, onPrepare }) {
  const telemetry = useRoiOccupancy({ branchId, roiId: roi.id, accessToken });
  const view = roiOccupancyPresentation({ ...telemetry, cameraOnline }, telemetry.now);
  return <View style={styles.card}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Preparar ${roi.name || 'zona'}`} disabled={!onPrepare}
      onPress={() => onPrepare?.(roi)} style={styles.zoneHeading}>
      <Text accessibilityRole="header" style={[styles.heading, styles.zoneTitle]}>{roi.name || 'Zona'}</Text>
      {onPrepare ? <ArrowUpRight /> : null}
    </Pressable>
    {roi.product_name ? <Text style={styles.copy}>{roi.product_name}</Text> : null}
    <View style={styles.row}>
      {view.label === '—' ? <View accessible accessibilityLabel="Ocupación visual: sin lectura"><NoReading /></View>
        : <Text accessibilityLabel={`Ocupación visual: ${view.label}`} style={[styles.value, view.outdated && styles.old]}>{view.label}</Text>}
      {cameraOnline !== false ? <Text style={styles.status}>{view.status}</Text> : null}
      {telemetry.loading ? <ActivityIndicator color={T.primary} accessibilityLabel="Actualizando ocupación" /> : null}
    </View>
    {cameraOnline === false ? <View style={[styles.warningPanel, styles.row]}>
      <CloudOffIcon color={T.warningInk} />
      <Text style={styles.warning}>Sin conexión con la cámara</Text>
    </View> : null}
    {view.camMoved ? <Text style={styles.warning}>Vuelve a preparar esta zona para medir.</Text> : null}
    {telemetry.error ? <>
      <Text style={styles.copy}>{view.detail}</Text>
      <DevicesAction secondary accessibilityLabel={`Actualizar ocupación de ${roi.name || 'zona'}`} disabled={telemetry.loading} onPress={telemetry.refresh}>Reintentar</DevicesAction>
    </> : null}
  </View>;
}

export default function RoiOccupancyPanel({ branchId, shelfId, accessToken, cameraOnline, onPrepare }) {
  const state = useData('listRois', { branchId, shelfId });
  const rois = state.data?.rois;
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.heading}>Ocupación visual por zona</Text>
    {state.loading ? <View style={styles.progress} accessibilityLiveRegion="polite">
      <ActivityIndicator color={T.primary} /><Text style={styles.copy}>Cargando zonas…</Text>
    </View> : state.error ? <>
      <DevicesNotice tone="error" title="No pudimos cargar las zonas">Intenta de nuevo.</DevicesNotice>
      <DevicesAction secondary onPress={state.reload}>Reintentar</DevicesAction>
    </> : <>
      {Array.isArray(rois) ? rois.length ? rois.map((roi) =>
        <RoiOccupancyCard key={`${branchId}:${shelfId}:${roi.id}:${state.data.applied_version}:${roi.calibration_version}:${accessToken}`}
          branchId={branchId} roi={roi} accessToken={accessToken} cameraOnline={cameraOnline} onPrepare={onPrepare} />) :
        <DevicesNotice title="Sin zonas">Configura una zona y prepárala para comenzar a medir.</DevicesNotice> :
        <DevicesNotice tone="error" title="No pudimos mostrar las zonas">Intenta actualizar la lista.</DevicesNotice>}
      <DevicesAction secondary onPress={state.reload}>Actualizar zonas</DevicesAction>
    </>}
  </View>;
}
