import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import { useSafeInsets } from '../../components/safeArea';
import { homeTokens as T } from '../../theme/home';
import { shelfStateStyles as S } from '../../theme/shelfStates';
import { thresholdStyles as F } from '../../theme/thresholds';
import { ShelfStatesAction } from './ShelfStatesUI';

export function ThresholdsPage({ go, busy, children }) {
  const insets = useSafeInsets();
  return <View style={S.page}>
    <KeyboardAvoidingView style={S.scroll} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top}>
      <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
        <View style={S.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver a Ocupación por cámara"
            accessibilityState={{ disabled: busy }} disabled={busy}
            onPress={() => go('shelf-states')} style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
            <AccountIcon name="back" /><Text style={S.backText}>Ocupación por cámara</Text>
          </Pressable>
          <Text accessibilityRole="header" style={S.title}>Umbrales de ocupación</Text>
          <Text style={S.caption}>Define cuándo el espacio ocupado de cada zona es medio, bajo o agotado. No modifica el inventario.</Text>
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

function ThresholdField({ label, hint, zone, value, editable, onChangeText, samples = false }) {
  const [focused, setFocused] = useState(false);
  return <View style={F.field}>
    <Text style={F.label}>{label}</Text>
    <View style={[F.inputWrap, focused && F.inputFocused, !editable && S.disabled]}>
      <TextInput accessibilityLabel={`${label} · ${zone}`} accessibilityHint={hint}
        accessibilityState={{ disabled: !editable }} value={value ?? ''} editable={editable}
        onChangeText={onChangeText} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        keyboardType={samples ? 'number-pad' : 'decimal-pad'} autoCorrect={false}
        selectionColor={T.primary} style={F.input} />
      {!samples ? <Text style={F.unit} accessible={false}>%</Text> : null}
    </View>
    <Text style={S.meta}>{hint}</Text>
  </View>;
}

export function ThresholdCard({ item, draft, editable, busy, saving, onChange, onSave }) {
  const zone = item.roi_name || 'Zona';
  return <View style={F.card}>
    <View style={F.heading}>
      <Text accessibilityRole="header" style={S.cardTitle}>{zone}</Text>
      <Text style={S.detail}>{[item.shelf_name, item.sku || 'Sin SKU'].filter(Boolean).join(' · ')}</Text>
    </View>
    <ThresholdField label="Agotado hasta (%)" hint="Límite inferior: desde 0 %, por debajo del nivel bajo."
      zone={zone} value={draft.empty} editable={editable && !busy}
      onChangeText={text => onChange('empty', text)} />
    <ThresholdField label="Bajo hasta (%)" hint="Mayor que agotado y menor que medio."
      zone={zone} value={draft.low} editable={editable && !busy}
      onChangeText={text => onChange('low', text)} />
    <ThresholdField label="Medio hasta (%)" hint="Mayor que bajo y menor que 100 %."
      zone={zone} value={draft.medium} editable={editable && !busy}
      onChangeText={text => onChange('medium', text)} />
    <ThresholdField label="Muestras para confirmar" hint="Número de lecturas para confirmar el estado: de 1 a 100."
      zone={zone} value={draft.samples} editable={editable && !busy} samples
      onChangeText={text => onChange('samples', text)} />
    <ShelfStatesAction onPress={onSave} loading={saving} loadingLabel="Guardando…"
      disabled={!editable || busy}>Guardar en el sistema</ShelfStatesAction>
  </View>;
}
