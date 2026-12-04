import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Nav } from '../components/ui';
import BranchSwitcher from '../components/BranchSwitcher';
import { useDevices } from '../context/DeviceContext';
import { useAuth } from '../context/AuthContext';
import { visiblePanelSections } from '../utils/staffAccess';
import { navIcons, frameIcons } from '../theme/assets';
import { styles } from '../theme/styles';

function PanelTile({ title, detail, icon, onPress }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.panelTile, pressed && { opacity: .78 }]}>
    <View style={styles.panelTileIcon}><Image source={icon} style={styles.quickIconImage} /></View>
    <Text style={styles.panelTileTitle}>{title}</Text>
    <Text style={styles.panelTileDetail}>{detail}</Text>
    <Text style={styles.panelTileArrow}>›</Text>
  </Pressable>;
}

export default function PanelScreen({ go }) {
  const { user } = useAuth();
  const d = useDevices();
  const access = visiblePanelSections(user);
  const hasAdminTools = access.operations || access.approve || access.tokens || access.logs || access.people || access.branch;
  return <View style={styles.appPage}>
    <ScrollView contentContainerStyle={styles.panelContent}>
      <View style={styles.homeHeader}>
        <View style={{ flex: 1, paddingRight: 10 }}><Text style={styles.homeBrand}>Panel</Text><Text style={styles.homeBranchCaption}>Administración de la tienda</Text></View>
        <BranchSwitcher />
      </View>

      <View style={styles.panelHero}><Text style={styles.panelHeroTitle}>Gestiona tu sucursal</Text><Text style={styles.panelHeroText}>Accede a las herramientas de operación sin mezclar configuración, personal y dispositivos en una sola lista.</Text></View>
      <View style={styles.panelGrid}>
        <PanelTile title="Control de LED" detail="Productos asociados · ON / OFF" icon={frameIcons.shelves}
          onPress={() => { d.setDraft({ controlBack: 'panel' }); go('test-product-light'); }} />
        <PanelTile title="Estantes" detail="Productos, luces y cámara de cada repisa." icon={frameIcons.shelves} onPress={() => go('shelves')} />
        {access.mapDraft ? <PanelTile title="Mapa del local" detail="Dibuja, asocia estantes y publica el croquis." icon={frameIcons.shelves} onPress={() => go('map-draft')} /> : null}
        <PanelTile title="Ver mapa publicado" detail="Consulta la distribución del local." icon={frameIcons.shelves} onPress={() => go('map-published')} />
      </View>

      {access.operations || access.editBranch ? <>
        <Text style={styles.homeSectionLabel}>Operación</Text>
        <View style={styles.panelGrid}>
          {access.editBranch ? <PanelTile title="Info de la tienda" detail="Horario, rubro, zona horaria y datos." icon={frameIcons.shelves} onPress={() => go('branch-edit')} /> : null}
          {access.operations ? <PanelTile title="Dispositivos" detail="Equipos, búsqueda y configuración." icon={navIcons.settings} onPress={() => go('devices')} /> : null}
          <PanelTile title="Repisas" detail="Estado visual y umbrales por zona." icon={frameIcons.shelves} onPress={() => go('shelf-states')} />
          {access.operations ? <PanelTile title="Productos" detail="Catálogo usado por estantes y cámaras." icon={frameIcons.inventory} onPress={() => go('products')} /> : null}
        </View>
      </> : null}

      {access.approve || access.tokens || access.logs || access.people || access.branch ? <>
        <Text style={styles.homeSectionLabel}>Personal y registro</Text>
        <View style={styles.panelGrid}>
          {access.people ? <PanelTile title="Personas" detail="Empleados, clientes y proveedores." icon={navIcons.panel} onPress={() => go('people')} /> : null}
          {access.approve ? <PanelTile title="Aprobar usuarios" detail="Revisa cuentas pendientes." icon={navIcons.panel} onPress={() => go('approve')} /> : null}
          {access.tokens ? <PanelTile title="Tokens" detail="Administra accesos de registro." icon={navIcons.settings} onPress={() => go('tokens')} /> : null}
          {access.logs ? <PanelTile title="Bitácora" detail="Consulta y descarga lo ocurrido en la sucursal." icon={navIcons.panel} onPress={() => go('logs')} /> : null}
          {access.branch ? <PanelTile title="Nueva sucursal" detail="Agrega otra tienda a la empresa." icon={frameIcons.shelves} onPress={() => go('branch')} /> : null}
        </View>
      </> : null}

      {!hasAdminTools ? <View style={styles.panelEmpty}><Text style={styles.panelEmptyTitle}>Sin herramientas administrativas</Text><Text style={styles.panelEmptyText}>Tu cuenta puede consultar la operación disponible, pero no administrar personal o dispositivos.</Text></View> : null}
    </ScrollView>
    <Nav active="panel" go={go} />
  </View>;
}
