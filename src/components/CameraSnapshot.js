import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { deviceAdapter } from '../services/deviceAdapter';
import { projectSnapshotRois } from '../utils/snapshotRois';
import { cameraZonesStyles as Z } from '../theme/cameraZones';
import { homeTokens as T } from '../theme/home';

// Read-only overlays: the JPEG and the camera's ROI configuration stay untouched.
export default function CameraSnapshot({ snapshot, branchId, shelfId, accessToken, accessibilityLabel, onError }) {
  const scope = JSON.stringify([branchId, shelfId, accessToken]);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!branchId || !shelfId) return;
    let active = true;
    deviceAdapter.listRois({ branchId, shelfId, accessToken })
      .then(value => {
        if (active) setResult({ scope, rois: value?.rois || [], error: false });
      })
      .catch(() => {
        if (active) setResult({ scope, rois: [], error: true });
      });
    return () => { active = false; };
  }, [branchId, shelfId, accessToken, scope, snapshot.fingerprint, snapshot.capturedAt]);
  const current = result?.scope === scope ? result : null;
  return <View style={styles.frame}>
    <SnapshotImage key={snapshot.uri} uri={snapshot.uri} rois={current?.rois}
      accessibilityLabel={accessibilityLabel} onError={onError} />
    {current?.error ? <Text style={styles.notice}>No pudimos cargar las zonas.</Text> : null}
  </View>;
}

function SnapshotImage({ uri, rois, accessibilityLabel, onError }) {
  const [frame, setFrame] = useState(null);
  const [image, setImage] = useState(null);
  const zones = projectSnapshotRois(rois, frame, image);
  return <View style={styles.frame} onLayout={event => setFrame(event.nativeEvent.layout)}>
    <Image source={{ uri }} style={styles.image} resizeMode="contain"
      accessibilityLabel={zones.length
        ? `${accessibilityLabel}. Zonas configuradas: ${zones.map(zone => zone.label).join(', ')}`
        : accessibilityLabel}
      onLoad={event => setImage(event.nativeEvent.source)}
      onError={event => { setImage(null); onError?.(event); }} />
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {zones.map(({ id, label, ...rect }) => <View key={id} style={[Z.zone, styles.zone, rect]}>
        <Text style={Z.zoneLabel} numberOfLines={1}>{label}</Text>
      </View>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  frame: { width: '100%', height: '100%' },
  image: { width: '100%', height: '100%' },
  zone: { borderColor: T.primary, backgroundColor: 'rgba(10, 65, 116, 0.18)', overflow: 'hidden' },
  notice: { position: 'absolute', bottom: 8, left: 8, right: 8, color: T.text, backgroundColor: T.surface, padding: 6, borderRadius: 4, fontSize: 12 },
});
