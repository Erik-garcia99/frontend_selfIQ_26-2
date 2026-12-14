import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AccountField } from '../../components/account';
import DetailsIcon from '../../components/DetailsIcon';
import { liveAlertStyles as S } from '../../theme/liveAlerts';
import { applyAlertFilters, filterDraft, typeLabels } from './liveAlertsModel';

export function AlertButton({ children, onPress, disabled = false, secondary = false }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [S.button, secondary && S.buttonSecondary, disabled && S.disabled, pressed && S.pressed]}>
    <Text style={[S.buttonText, secondary && S.buttonSecondaryText]}>{children}</Text>
  </Pressable>;
}

export function AlertChoices({ label, items, value, onChange }) {
  return <View style={S.filterGroup}>
    {label ? <Text style={S.sectionLabel}>{label}</Text> : null}
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={S.chips}>
      {items.map(([id, title]) => <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: value === id }}
        onPress={() => onChange(id)} style={({ pressed }) => [S.chip, value === id && S.chipSelected, pressed && S.pressed]}>
        <Text style={[S.chipText, value === id && S.chipTextSelected]}>{title}</Text>
      </Pressable>)}
    </View>
  </View>;
}

export function AlertDisclosure({ label, open, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded: Boolean(open) }}
    accessibilityLabel={`${open ? 'Ocultar' : 'Mostrar'} ${label.toLowerCase()}`}
    onPress={onPress} style={({ pressed }) => [S.disclosure, pressed && S.pressed]}>
    <Text style={S.disclosureText}>{label}</Text><DetailsIcon />
  </Pressable>;
}

export function AlertsFilterPanel({ filters, onApply, onClear }) {
  const [draft, setDraft] = useState(() => filterDraft(filters));
  const [errors, setErrors] = useState({});
  const [codesVisible, setCodesVisible] = useState(Boolean(filters.node_id || filters.product_id));
  const update = field => value => {
    setDraft(previous => ({ ...previous, [field]: value }));
    setErrors(previous => ({ ...previous, [field]: '' }));
  };
  function apply() {
    const next = applyAlertFilters(draft);
    setErrors(next.errors);
    if (next.errors.node_id || next.errors.product_id) setCodesVisible(true);
    if (!Object.keys(next.errors).length) onApply(next.filters);
  }
  return <View style={S.card}>
    <Text accessibilityRole="header" style={S.heading}>Filtrar alertas</Text>
    <AlertChoices label="Tipo" items={[['', 'Todos'], ...Object.entries(typeLabels)]} value={draft.alert_type} onChange={update('alert_type')} />
    <AlertChoices label="Importancia" items={[['', 'Todas'], ['critical', 'Urgente'], ['warning', 'Aviso'], ['info', 'Información']]}
      value={draft.severity} onChange={update('severity')} />
    <Text style={S.muted}>Fechas opcionales: día/mes/año. Se usa la hora de tu teléfono.</Text>
    <AccountField label="Desde" value={draft.since} onChangeText={update('since')} error={errors.since} autoCorrect={false} />
    <AccountField label="Hasta" value={draft.until} onChangeText={update('until')} error={errors.until} autoCorrect={false} />
    <AlertDisclosure label="Buscar por código" open={codesVisible} onPress={() => setCodesVisible(value => !value)} />
    {codesVisible ? <>
      <Text style={S.muted}>Solo si necesitas filtrar un equipo o producto concreto.</Text>
      <AccountField label="Código del equipo" value={draft.node_id} onChangeText={update('node_id')} error={errors.node_id} autoCapitalize="none" autoCorrect={false} />
      <AccountField label="Código del producto" value={draft.product_id} onChangeText={update('product_id')} error={errors.product_id} autoCapitalize="none" autoCorrect={false} />
    </> : null}
    <View style={S.toolbar}>
      <AlertButton onPress={apply}>Aplicar filtros</AlertButton>
      <AlertButton secondary onPress={onClear}>Limpiar filtros</AlertButton>
    </View>
  </View>;
}
