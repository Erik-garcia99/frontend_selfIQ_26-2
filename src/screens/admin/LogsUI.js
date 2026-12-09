import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import BranchSwitcher from '../../components/BranchSwitcher';
import { useSafeInsets } from '../../components/safeArea';
import { logStyles as L } from '../../theme/logs';
import { homeTokens as T } from '../../theme/home';

// Marco y controles compartidos por Historial de cambios.
export function LogsPage({ go, busy = false, children }) {
  const insets = useSafeInsets();
  return <View style={L.page}>
    <ScrollView style={L.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[L.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={L.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver a Tienda" disabled={busy}
          onPress={() => go('panel')} style={({ pressed }) => [L.back, busy && L.disabled, pressed && L.pressed]}>
          <AccountIcon name="back" /><Text style={L.backText}>Tienda</Text>
        </Pressable>
        <Text accessibilityRole="header" style={L.title}>Historial de cambios</Text>
        <Text style={L.caption}>Lo que ha pasado en tu tienda, en orden.</Text>
        <BranchSwitcher appearance="home" />
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function LogsCard({ title, hint, children }) {
  return <View style={L.card}>
    {title ? <Text accessibilityRole="header" style={L.cardTitle}>{title}</Text> : null}
    {hint ? <Text style={L.cardHint}>{hint}</Text> : null}
    {children}
  </View>;
}

export function LogsNotice({ title, tone = 'soft', children }) {
  const error = tone === 'error';
  return <View style={[L.notice, error && L.noticeError]} accessibilityLiveRegion="polite">
    {title ? <Text style={[L.noticeTitle, error && L.noticeErrorTitle]}>{title}</Text> : null}
    {children ? <Text style={[L.noticeText, error && L.noticeErrorText]}>{children}</Text> : null}
  </View>;
}

export function LogsAction({ children, onPress, secondary = false, loading = false, disabled = false }) {
  const off = disabled || loading;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy: loading }}
    disabled={off} onPress={onPress}
    style={({ pressed }) => [L.action, secondary && L.actionSecondary, off && L.disabled, pressed && L.pressed]}>
    <Text style={[L.actionText, secondary && L.actionSecondaryText]}>{children}</Text>
  </Pressable>;
}

export function LogsField({ label, value, onChangeText, placeholder, hint, editable = true, style }) {
  return <View style={[L.field, style]}>
    <Text style={L.fieldLabel}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
      placeholder={placeholder} placeholderTextColor={T.secondary} editable={editable}
      autoCapitalize="none" autoCorrect={false} style={L.input} />
    {hint ? <Text style={L.fieldHint}>{hint}</Text> : null}
  </View>;
}

export function LogsChoices({ label, options, value, onChange, disabled = false }) {
  return <View style={L.field}>
    {label ? <Text style={L.fieldLabel}>{label}</Text> : null}
    <View style={L.choices} accessibilityLabel={label}>{options.map(([id, text]) => {
      const active = value === id;
      return <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: active, disabled }}
        disabled={disabled} onPress={() => onChange(id)}
        style={({ pressed }) => [L.choice, active && L.choiceOn, disabled && L.disabled, pressed && L.pressed]}>
        <Text style={[L.choiceText, active && L.choiceTextOn]}>{text}</Text>
      </Pressable>;
    })}</View>
  </View>;
}

export function LogsLoading({ children }) {
  return <View style={L.loading}>
    <ActivityIndicator size="small" color={T.primary} />
    <Text style={L.loadingText}>{children}</Text>
  </View>;
}

export function LogsEmpty({ title, children, action }) {
  return <View style={L.empty}>
    <Text style={L.emptyTitle}>{title}</Text>
    {children ? <Text style={L.emptyText}>{children}</Text> : null}
    {action}
  </View>;
}

export function LogsPager({ page, hasMore, onChange, loading = false }) {
  return <View style={L.pager}>
    <Pressable accessibilityRole="button" accessibilityLabel="Página anterior"
      disabled={page <= 1 || loading} onPress={() => onChange(page - 1)}
      style={({ pressed }) => [L.pagerButton, (page <= 1 || loading) && L.disabled, pressed && L.pressed]}>
      <Text style={L.pagerButtonText}>Anterior</Text>
    </Pressable>
    <Text style={L.pagerLabel}>Página {page}{hasMore ? '' : ' · última'}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Página siguiente"
      disabled={!hasMore || loading} onPress={() => onChange(page + 1)}
      style={({ pressed }) => [L.pagerButton, (!hasMore || loading) && L.disabled, pressed && L.pressed]}>
      <Text style={L.pagerButtonText}>Siguiente</Text>
    </Pressable>
  </View>;
}

export function LogsEntry({ first = false, date, title, detail, category, severity, node = false, onNode }) {
  const severityStyle = severity === 'critical' ? L.chipCritical : severity === 'warning' ? L.chipWarning : null;
  return <View style={[L.entry, !first && L.separator]}>
    <View style={L.entryTop}>
      <Text style={L.entryDate}>{date}</Text>
      <View style={L.chipRow}>
        {category ? <Text style={L.chip}>{category}</Text> : null}
        {severity ? <Text style={[L.chip, severityStyle]}>{severity}</Text> : null}
      </View>
    </View>
    <Text style={L.entryTitle}>{title}</Text>
    {detail ? <Text style={L.entryDetail}>{detail}</Text> : null}
    {node && onNode ? <Pressable accessibilityRole="button" onPress={onNode}
      style={({ pressed }) => [L.link, pressed && L.pressed]}>
      <Text style={L.linkText}>Ver solo este equipo</Text>
    </Pressable> : null}
  </View>;
}

// Panel del archivo descargable. El límite va en el panel y el texto se
// desplaza dentro, con cierre por fondo, botón y tecla Atrás.
export function LogsSheet({ visible, title, text, onClose }) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <Pressable style={L.modalLayer} onPress={onClose} accessible={false}>
      <Pressable style={L.modal} onPress={(event) => event.stopPropagation()}
        accessible={false} accessibilityViewIsModal>
        <View style={L.modalBody}>
          <Text style={L.modalTitle}>{title}</Text>
          <ScrollView style={L.csv}>
            <Text selectable style={L.csvText}>{text}</Text>
          </ScrollView>
          <LogsAction onPress={onClose}>Cerrar</LogsAction>
        </View>
      </Pressable>
    </Pressable>
  </Modal>;
}
