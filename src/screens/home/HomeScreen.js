import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Nav } from '../../components/ui';
import BranchSwitcher from '../../components/BranchSwitcher';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { navIcons } from '../../theme/assets';
import { homeStyles as S, homeTokens } from '../../theme/home';
import { canManage } from '../../utils/validation';
import TemperatureIndicator from '../../components/TemperatureIndicator';
import { useTemperature } from '../../utils/useTemperature';
import { useOccupancy } from '../../utils/useOccupancy';
import { useSafeInsets } from '../../components/safeArea';
import ArrowUpRight from '../../components/ArrowUpRight';
import NoReading from '../../components/NoReading';
import { homeReading } from '../../utils/homeReading';
import { useShelfStates } from '../../utils/useShelfStates';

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
  const occupancyReading = occupancyPresentation(occupancy);
  const shelves = useShelfStates({ branchId, accessToken });
  const attention = (shelves.states || []).filter(s => s.status === 'low' || s.status === 'empty').length;
  const shelfValue = !branchId ? 'Sin sucursal' : shelves.loading ? 'Consultando…'
    : shelves.error ? 'Sin conexión' : attention ? `${attention} por revisar` : 'Sin alertas';

  useEffect(() => {
    let active = true;
    apiRequest('/health').then(() => { if (active) setApiOnline(true); }).catch(() => { if (active) setApiOnline(false); });
    return () => { active = false; };
  }, []);

  return <View style={styles.appPage}>
    <ScrollView contentContainerStyle={styles.homeContent}>
      <View style={styles.homeHeader}>
        <View style={{ flex: 1, paddingRight: 10 }}><Text style={styles.homeBrand}>SelfIQ</Text><Text style={styles.homeBranchCaption}>{branch?.name || 'Selecciona una sucursal'}</Text></View>
        <BranchSwitcher />
      </View>
      <Text accessibilityRole="header" style={S.heading}>Tu tienda,{'\n'}a simple vista.</Text>

      {branchId ? readings : <View style={S.card}>
        <Text style={S.label}>Elige una tienda</Text>
        <Text style={S.note}>Usa el selector de arriba para consultar su información.</Text>
      </View>}

      <View>
        <Text accessibilityRole="header" style={S.sectionTitle}>A mano</Text>
        <View style={S.grid}>
          <QuickTile title="Alertas" icon={navIcons.alerts} onPress={() => go('alerts')} soft />
          {canManage(user) ? <QuickTile title="Equipos" icon={navIcons.settings} onPress={() => go('devices')} /> : null}
          <QuickTile title="Administrar tienda" icon={navIcons.panel} onPress={() => go('panel')} />
          <QuickTile title="Mi cuenta" icon={navIcons.settings} onPress={() => go('settings')} soft />
        </View>

      <View style={styles.hello}><Text style={styles.helloText}>Hola, {user?.first_name || 'usuario'}</Text><Text style={styles.helloSub}>Esto es lo más importante de tu tienda ahora.</Text></View>

      <Text style={styles.homeSectionLabel}>Resumen de la sucursal</Text>
      <View style={styles.current}><View style={styles.homeMetricIcon}><Image source={frameIcons.occupancy || navIcons.panel} style={styles.peopleImage} /></View><View style={styles.currentInfo}><Text style={styles.currentTitle}>Aforo actual</Text><Text style={styles.currentNumber}>{occupancyReading.label}</Text><Text style={styles.quickDetail}>{occupancyReading.status}</Text></View><TemperatureIndicator telemetry={telemetry} /></View>

      <View style={styles.cardsRow}>
        {[
          ['Estantes', frameIcons.shelves, shelfValue, () => go('shelf-states')],
          ['Inventario', frameIcons.inventory, 'Sin lecturas'],
          ['Sistema', navIcons.settings, apiOnline === null ? 'Revisando…' : apiOnline && branch?.is_online ? 'Operativo' : 'Revisar'],
        ].map(([label, icon, value, onPress]) => {
          const card = <><Image source={icon} style={styles.cardIcon} /><Text style={styles.statusTitle}>{label}</Text><Text style={styles.statusValue}>{value}</Text></>;
          return onPress ? <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={({ pressed }) => [styles.statusCard, pressed && { opacity: .78 }]}>{card}</Pressable>
            : <View key={label} style={styles.statusCard}>{card}</View>;
        })}
      </View>

      <Text style={styles.homeSectionLabel}>Acciones rápidas</Text>
      <View style={styles.homeQuickGrid}>
        {canManage(user) ? <QuickCard title="Dispositivos" detail="Consulta, agrega y configura equipos." icon={navIcons.settings} onPress={() => go('devices')} /> : null}
        <QuickCard title="Alertas" detail="Revisa eventos que necesitan atención." icon={navIcons.alerts} onPress={() => go('alerts')} />
        <QuickCard title="Panel" detail="Personal, accesos y administración." icon={navIcons.panel} onPress={() => go('panel')} />
        <QuickCard title="Mi cuenta" detail="Perfil, seguridad y preferencias." icon={navIcons.settings} onPress={() => go('settings')} />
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
