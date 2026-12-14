import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { BottomNav } from '../layout';
import { useSafeInsets } from '../safeArea';
import DetailsIcon from '../DetailsIcon';
import { mapStyles as S } from '../../theme/maps';

// Marco común de consulta del mapa. El personal usa sus valores por defecto;
// el cliente pasa su navegación y sus tokens, sin volver al marco antiguo.
export function MapPage({ children, go, scrollEnabled = true, nav: Nav = BottomNav,
  active = 'panel', appearance = 'soft', styles = S }) {
  const insets = useSafeInsets();
  return <View style={styles.page}>
    <ScrollView style={styles.scroll} scrollEnabled={scrollEnabled} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>{children}</ScrollView>
    <Nav go={go} active={active} appearance={appearance} />
  </View>;
}

export function MapHeader({ title, subtitle, back = 'Tienda', onBack, plainBack = false }) {
  return <View style={S.header}>
    {onBack ? <Pressable accessibilityRole="button" accessibilityLabel={plainBack ? back : `Volver a ${back}`}
      onPress={onBack} style={({ pressed }) => [S.back, pressed && S.pressed]}>
      <Text style={S.backText}>‹ {back}</Text>
    </Pressable> : null}
    <Text accessibilityRole="header" style={S.title}>{title}</Text>
    {subtitle ? <Text style={S.subtitle}>{subtitle}</Text> : null}
  </View>;
}

// El contenido secundario no se monta hasta abrirlo. Cerrar una sección no
// descarta su borrador: los valores siguen perteneciendo a la pantalla.
export function MapDisclosure({ title, children, disabled = false, forceOpen = false }) {
  const [open, setOpen] = useState(false);
  const expanded = open || forceOpen;
  return <View style={S.disclosure}>
    <Pressable accessibilityRole="button" accessibilityLabel={title}
      accessibilityState={{ expanded, disabled: disabled || forceOpen }}
      disabled={disabled || forceOpen} onPress={() => setOpen(value => !value)}
      style={({ pressed }) => [S.disclosureButton, disabled && S.disabled, pressed && S.pressed]}>
      <Text style={S.disclosureLabel}>{title}</Text>
      <DetailsIcon />
    </Pressable>
    {expanded ? <View style={S.disclosureBody}>{children}</View> : null}
  </View>;
}
