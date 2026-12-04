import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import BranchSwitcher from '../../components/BranchSwitcher';
import DetailsIcon from '../../components/DetailsIcon';
import { useSafeInsets } from '../../components/safeArea';
import { shelvesStyles as S } from '../../theme/shelves';

export function ShelfAction({ children, onPress, disabled = false, secondary = false }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [S.action, secondary && S.secondary, disabled && S.disabled, pressed && S.pressed]}>
    <Text style={[S.actionText, secondary && S.secondaryText]}>{children}</Text>
  </Pressable>;
}

export function ShelvesPage({ go, back, busy, children }) {
  const insets = useSafeInsets();
  const backLabel = back === 'home' ? 'Inicio' : 'Tienda';
  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Volver a ${backLabel}`}
          disabled={busy} onPress={() => go(back)} style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
          <AccountIcon name="back" /><Text style={S.backText}>{backLabel}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={S.title}>Estantes</Text>
        <BranchSwitcher appearance="home" />
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function ShelfListCard({ shelf, expanded, onToggle, children }) {
  const products = Number.isInteger(shelf.productCount) && shelf.productCount >= 0
    ? `${shelf.productCount} ${shelf.productCount === 1 ? 'producto' : 'productos'}` : 'Productos sin consultar';
  const lights = Number.isInteger(shelf.lightCount) && shelf.lightCount >= 0
    ? shelf.lightCount === 0 ? 'Sin luces' : `${shelf.lightCount} ${shelf.lightCount === 1 ? 'luz' : 'luces'}` : 'Luces sin consultar';
  return <View style={[S.card, expanded && S.cardOpen]}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
      accessibilityLabel={`${expanded ? 'Ocultar' : 'Ver'} detalles de ${shelf.name}`}
      onPress={onToggle} style={({ pressed }) => [S.cardHead, pressed && S.pressed]}>
      <View style={S.row}>
        <View style={S.icon}><AccountIcon name="shelves" /></View>
        <View style={S.body}>
          <Text style={S.name}>{shelf.name}</Text>
          <Text style={S.detail}>{shelf.location || 'Sin ubicación'}</Text>
        </View>
        <DetailsIcon />
      </View>
      <View style={S.facts}>
        <Text style={S.fact}>{products}</Text>
        <Text style={S.fact}>{lights}</Text>
        <Text style={S.fact}>{shelf.cameraName ? `Cámara: ${shelf.cameraName}` : 'Sin cámara'}</Text>
      </View>
    </Pressable>
    {expanded ? <View style={S.expanded}>{children}</View> : null}
  </View>;
}

export function ShelfNotice({ title, children }) {
  return <View style={S.notice} accessibilityLiveRegion="polite">
    <Text style={S.noticeTitle}>{title}</Text>
    {children ? <Text style={S.detail}>{children}</Text> : null}
  </View>;
}

export function ShelvesHelp() {
  const [open, setOpen] = useState(false);
  return <View style={S.help}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
      onPress={() => setOpen(value => !value)} style={S.helpTrigger}>
      <DetailsIcon /><Text style={S.backText}>Cómo preparar un estante</Text>
    </Pressable>
    {open ? <ShelfNotice title="Antes de vincular la cámara">
      Crea los productos y agrégalos al estante. Luego vincula la cámara, marca las zonas y prepara sus referencias vacía y llena.
    </ShelfNotice> : null}
  </View>;
}

export function ShelfDetailSection({ title, children }) {
  return <View style={S.detailSection}>
    <Text accessibilityRole="header" style={S.detailHeading}>{title}</Text>
    {children}
  </View>;
}

export function ShelfDetailRow({ title, detail, onPress, disabled = false }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`Ver opciones de ${title}`}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [S.detailRow, disabled && S.disabled, pressed && S.pressed]}>
    <View style={S.body}>
      <Text style={S.detailName}>{title}</Text>
      {detail ? <Text style={S.detail}>{detail}</Text> : null}
    </View>
    <DetailsIcon />
  </Pressable>;
}

export function ShelfDisclosure({ label, open, onToggle, disabled = false, children }) {
  return <View style={S.detailGroup}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open, disabled }}
      disabled={disabled} onPress={onToggle} style={S.disclosure}>
      <Text style={S.detailHeading}>{label}</Text><DetailsIcon />
    </Pressable>
    {open ? <View style={S.changes}>{children}</View> : null}
  </View>;
}
