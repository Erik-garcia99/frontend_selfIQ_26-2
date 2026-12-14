import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Nav } from '../../components/ui';
import BranchSwitcher from '../../components/BranchSwitcher';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { navIcons, frameIcons, clientNavIcons } from '../../theme/assets';
import { homeStyles as S, homeTokens } from '../../theme/home';
import TemperatureIndicator from '../../components/TemperatureIndicator';
import { useTemperature } from '../../utils/useTemperature';
import { useOccupancy } from '../../utils/useOccupancy';
import { useSafeInsets } from '../../components/safeArea';
import ArrowUpRight from '../../components/ArrowUpRight';
import NoReading from '../../components/NoReading';
import { homeReading } from '../../utils/homeReading';
import { canManage } from '../../utils/validation';

export function QuickTile({ title, icon, onPress, soft = false }) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [S.tile, soft && S.tileSoft, pressed && S.pressed]}>
    <View style={S.tileTop}>
      <Image source={icon} style={S.icon} accessible={false} />
      <ArrowUpRight />
    </View>
    <Text style={S.tileText}>{title}</Text>
  </Pressable>;
}

export function HomeReadingsView({ occupancy, telemetry, branchId }) {
  const current = homeReading({ ...occupancy, branchId }, 'occupancy');

  return <View style={S.readings}>
    <View style={S.hero}>
      <View style={S.heroHeader}>
        <View style={S.heroIconWrap}><Image source={navIcons.panel} style={S.heroIcon} accessible={false} /></View>
        <Text style={S.heroLabel}>Personas en la tienda</Text>
      </View>
      {current.available ? <Text style={S.count}>{current.value}</Text>
        : <View accessible accessibilityLabel={current.status} style={S.missingValue}>
          <NoReading color={homeTokens.onPrimary} size={32} />
          <Text style={S.heroNote}>{current.status}</Text>
        </View>}
      <View style={S.heroFooter}>
        {current.available ? <Text style={S.heroNote}>Última lectura: {current.measuredAt.toLocaleString('es-MX')}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Actualizar personas en la tienda"
          onPress={occupancy.refresh} style={({ pressed }) => [S.refresh, pressed && S.pressed]}>
          <Text style={S.refreshText}>Actualizar</Text>
        </Pressable>
      </View>
    </View>
    <TemperatureIndicator telemetry={telemetry} appearance="home" />
  </View>;
}

function HomeReadings({ branchId, accessToken }) {
  const telemetry = useTemperature(accessToken, branchId);
  const occupancy = useOccupancy(accessToken, branchId);
  return <HomeReadingsView branchId={branchId} occupancy={occupancy} telemetry={telemetry} />;
}

export function HomeView({ go, user, branchId, readings }) {
  const insets = useSafeInsets();
  return <View style={S.page}>
    <ScrollView style={S.scroll} contentContainerStyle={[S.content, { paddingBottom: S.content.paddingBottom + insets.bottom }]}>
      <View style={S.header}>
        <Text style={S.brand}>SelfIQ</Text>
        <BranchSwitcher appearance="home" />
      </View>
      <Text accessibilityRole="header" style={S.heading}>Tu tienda,{'\n'}a simple vista.</Text>

      {branchId ? readings : <View style={S.card}>
        <Text style={S.label}>Elige una tienda</Text>
        <Text style={S.note}>Usa el selector de arriba para consultar su información.</Text>
      </View>}

      <View>
        <Text accessibilityRole="header" style={S.sectionTitle}>A mano</Text>
        <View style={S.grid}>
          <QuickTile title="Estantes" icon={frameIcons.shelves} onPress={() => go('shelves', { back: 'home' })} soft />
          <QuickTile title="Ver mapa" icon={clientNavIcons.map} onPress={() => go('map-published', { back: 'home' })} />
          {canManage(user) ? <QuickTile title="Equipos" icon={navIcons.settings} onPress={() => go('devices')} /> : null}
          <QuickTile title="Alertas" icon={navIcons.alerts} onPress={() => go('alerts')} soft />
        </View>
      </View>
    </ScrollView>
    <Nav active="home" go={go} appearance="home" />
  </View>;
}

export default function HomeScreen({ go }) {
  const { user, accessToken } = useAuth();
  const { branchId } = useDevices();
  // Reiniciar consultas locales al cambiar de tienda evita conservar la selección anterior.
  return <HomeView go={go} user={user} branchId={branchId}
    readings={branchId ? <HomeReadings key={branchId} branchId={branchId} accessToken={accessToken} /> : null} />;
}
