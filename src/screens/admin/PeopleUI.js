import { KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import { useSafeInsets } from '../../components/safeArea';
import { peopleStyles as P } from '../../theme/people';
import { homeTokens as T } from '../../theme/home';

// Marco y controles compartidos por las tres pestañas de Personas.
export function PeoplePage({ go, busy = false, title = 'Personas', back = 'panel', backLabel = 'Tienda', children }) {
  const insets = useSafeInsets();
  return <View style={P.page}>
    <ScrollView style={P.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[P.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={P.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Volver a ${backLabel}`} disabled={busy}
          onPress={() => go(back)} style={({ pressed }) => [P.back, busy && P.disabled, pressed && P.pressed]}>
          <AccountIcon name="back" /><Text style={P.backText}>{backLabel}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={P.title}>{title}</Text>
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

// Panel inferior propio de Personas: el límite va en el panel y el contenido
// se desplaza dentro, con cierre por fondo, botón y tecla Atrás.
export function PeopleSheet({ visible, title, onClose, busy = false, children }) {
  const insets = useSafeInsets();
  const close = () => { if (!busy) onClose(); };
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={insets.top} style={{ flex: 1 }}>
      <Pressable style={P.modalLayer} onPress={close} accessible={false}>
        <Pressable style={P.modal} onPress={(event) => event.stopPropagation()}
          accessible={false} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="none"
            contentContainerStyle={P.modalScroll}>
            <Text style={P.modalTitle}>{title}</Text>
            {children}
          </ScrollView>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  </Modal>;
}

export function PeopleTabs({ options, value, onChange }) {
  return <View style={P.tabs}>{options.map(([key, label]) => {
    const active = value === key;
    return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: active }}
      onPress={() => onChange(key)} style={({ pressed }) => [P.tab, active && P.tabOn, pressed && P.pressed]}>
      <Text style={[P.tabText, active && P.tabTextOn]}>{label}</Text>
    </Pressable>;
  })}</View>;
}

export function PeopleNotice({ title, tone = 'soft', children }) {
  const error = tone === 'error';
  const warning = tone === 'warning';
  return <View style={[P.notice, error && P.noticeError, warning && P.noticeWarning]} accessibilityLiveRegion="polite">
    {title ? <Text style={[P.noticeTitle, error && P.noticeErrorTitle, warning && P.noticeWarningTitle]}>{title}</Text> : null}
    {children ? <Text style={[P.noticeText, error && P.noticeErrorText, warning && P.noticeWarningText]}>{children}</Text> : null}
  </View>;
}

export function PeopleAction({ children, onPress, secondary = false, loading = false, disabled = false }) {
  const off = disabled || loading;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy: loading }}
    disabled={off} onPress={onPress}
    style={({ pressed }) => [P.action, secondary && P.secondary, off && P.disabled, pressed && P.pressed]}>
    <Text style={[P.actionText, secondary && P.secondaryText]}>{children}</Text>
  </Pressable>;
}

export function PeopleRow({ title, detail, inactive = false, badge, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
    style={({ pressed }) => [P.row, pressed && P.pressed]}>
    <View style={P.rowBody}>
      <Text style={P.rowName} numberOfLines={1}>{title}</Text>
      <Text style={P.rowDetail} numberOfLines={1}>{detail}</Text>
    </View>
    {badge ? <Text style={P.pendingChip}>{badge}</Text> : null}
    {inactive ? <Text style={P.inactive}>Dado de baja</Text> : null}
    <Text style={P.chevron}>›</Text>
  </Pressable>;
}

export function PeopleDetailRow({ label, value }) {
  return <View style={P.detailRow}>
    <Text style={P.detailLabel}>{label}</Text>
    <Text style={P.detailValue}>{value || 'Sin registrar'}</Text>
  </View>;
}

export function PeopleField({ label, value, onChangeText, password = false, keyboardType = 'default', error, disabled = false }) {
  return <View style={P.fieldGroup}>
    <Text style={P.fieldLabel}>{label}</Text>
    <TextInput accessibilityLabel={label} accessibilityHint={error || undefined}
      value={value} onChangeText={onChangeText} secureTextEntry={password}
      keyboardType={keyboardType} autoCapitalize={password ? 'none' : 'sentences'}
      autoCorrect={!password} editable={!disabled}
      placeholderTextColor={T.secondary} style={P.input} />
    {error ? <Text style={P.fieldError} accessibilityLiveRegion="polite">{error}</Text> : null}
  </View>;
}

export function PeopleChoices({ options, value, onChange }) {
  return <View style={P.choiceRow}>{options.map(([id, label]) => {
    const active = value === id;
    return <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: active }}
      onPress={() => onChange(id)} style={({ pressed }) => [P.choice, active && P.choiceOn, pressed && P.pressed]}>
      <Text style={[P.choiceText, active && P.choiceTextOn]}>{label}</Text>
    </Pressable>;
  })}</View>;
}

export function PeopleSearch({ value, onChangeText }) {
  return <TextInput accessibilityLabel="Buscar producto o SKU" placeholder="Buscar producto o SKU"
    placeholderTextColor={T.secondary} value={value} onChangeText={onChangeText}
    autoCapitalize="none" autoCorrect={false} style={P.search} />;
}

export function ProductSection({ title, count, children }) {
  return <View style={P.card}>
    <Text style={P.cardTitle}>{title}</Text>
    <Text style={P.sectionCount}>{count}</Text>
    {children}
  </View>;
}

export function PeoplePager({ page, pageCount, onChange }) {
  return <View style={P.pager}>
    <Pressable accessibilityRole="button" accessibilityLabel="Página anterior" disabled={page <= 1}
      onPress={() => onChange(page - 1)}
      style={({ pressed }) => [P.pagerButton, page <= 1 && P.disabled, pressed && P.pressed]}>
      <Text style={P.pagerButtonText}>Anterior</Text>
    </Pressable>
    <Text style={P.pagerLabel}>Página {page} de {pageCount}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Página siguiente" disabled={page >= pageCount}
      onPress={() => onChange(page + 1)}
      style={({ pressed }) => [P.pagerButton, page >= pageCount && P.disabled, pressed && P.pressed]}>
      <Text style={P.pagerButtonText}>Siguiente</Text>
    </Pressable>
  </View>;
}

export function ProductToggleRow({ name, sku, associated, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: associated }}
    onPress={onPress} style={({ pressed }) => [P.productRow, pressed && P.pressed]}>
    <View style={P.productBody}>
      <Text style={P.productName} numberOfLines={1}>{name}</Text>
      {sku ? <Text style={P.productSku} numberOfLines={1}>SKU {sku}</Text> : null}
    </View>
    <Text style={associated ? P.productOn : P.productOff}>{associated ? 'Asociado' : 'Agregar'}</Text>
  </Pressable>;
}
