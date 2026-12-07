import { Pressable, ScrollView, Text, View } from 'react-native';
import { BottomNav } from '../components/layout';
import { AccountIcon, AccountRow, AccountSection } from '../components/account';
import BranchSwitcher from '../components/BranchSwitcher';
import ArrowUpRight from '../components/ArrowUpRight';
import { useSafeInsets } from '../components/safeArea';
import { useDevices } from '../context/DeviceContext';
import { useAuth } from '../context/AuthContext';
import { visiblePanelSections } from '../utils/staffAccess';
import { storeStyles as S } from '../theme/store';

export function StoreTile({ title, icon, onPress, soft = false }) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [S.tile, soft && S.tileSoft, pressed && S.pressed]}>
    <View style={S.tileTop}><AccountIcon name={icon} /><ArrowUpRight /></View>
    <Text style={S.tileText}>{title}</Text>
  </Pressable>;
}

export function StoreView({ go, user, onGuide }) {
  const insets = useSafeInsets();
  const access = visiblePanelSections(user);
  const hasOrganization = access.operations || access.mapDraft || access.promotions;
  const hasAdministration = access.editBranch || access.people || access.approve || access.tokens || access.logs || access.branch;
  return <View style={S.page}>
    <ScrollView style={S.scroll} contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Text accessibilityRole="header" style={S.title}>Tienda</Text>
        <BranchSwitcher appearance="home" />
      </View>
      <View style={S.section}>
        <Text accessibilityRole="header" style={S.sectionTitle}>En el día a día</Text>
        <View style={S.grid}>
          <StoreTile title="Estantes" icon="shelves" onPress={() => go('shelves')} soft />
          <StoreTile title="Ver mapa" icon="map" onPress={() => go('map-published')} />
          <StoreTile title="Guía con luz" icon="light" onPress={onGuide} />
          {access.operations || access.editBranch ? <StoreTile title="Ocupación por cámara" icon="levels" onPress={() => go('shelf-states')} soft /> : null}
        </View>
      </View>
      {hasOrganization ? <AccountSection title="Organizar la tienda">
        {access.operations ? <AccountRow label="Productos" icon="products" onPress={() => go('products')} /> : null}
        {access.promotions ? <AccountRow label="Promociones" icon="promotions" onPress={() => go('promotions')} /> : null}
        {access.operations ? <AccountRow label="Equipos" icon="equipment" onPress={() => go('devices')} last={!access.mapDraft && !access.promotions} /> : null}
        {access.mapDraft ? <AccountRow label="Editar mapa" icon="map" onPress={() => go('map-draft')} last /> : null}
      </AccountSection> : null}
      {hasAdministration ? <AccountSection title="Administración">
        {access.editBranch ? <AccountRow label="Información de la tienda" icon="store" onPress={() => go('branch-edit')} /> : null}
        {access.people ? <AccountRow label="Personas" detail="Personal, clientes y proveedores" icon="people" onPress={() => go('people')} /> : null}
        {access.approve ? <AccountRow label="Aprobar cuentas" icon="person" onPress={() => go('approve')} /> : null}
        {access.tokens ? <AccountRow label="Claves de registro" icon="key" onPress={() => go('tokens')} /> : null}
        {access.logs ? <AccountRow label="Historial de cambios" icon="history" onPress={() => go('logs')} last={!access.branch} /> : null}
        {access.branch ? <AccountRow label="Agregar tienda" icon="store" onPress={() => go('branch')} last /> : null}
      </AccountSection> : null}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" />
  </View>;
}

export default function PanelScreen({ go }) {
  const { user } = useAuth();
  const d = useDevices();
  return <StoreView go={go} user={user} onGuide={() => {
    d.setDraft({ controlBack: 'panel' });
    go('test-product-light');
  }} />;
}
