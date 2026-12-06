import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import BranchSwitcher from '../../components/BranchSwitcher';
import ArrowUpRight from '../../components/ArrowUpRight';
import CloudOffIcon from '../../components/CloudOffIcon';
import { useSafeInsets } from '../../components/safeArea';
import { homeTokens as T } from '../../theme/home';
import { shelvesStyles as S } from '../../theme/shelves';
import { devicesListStyles as D } from '../../theme/devicesList';

export function DevicesAction({ children, onPress, accessibilityLabel, disabled = false, secondary = false, loading = false, loadingLabel = 'Procesando…' }) {
  const off = disabled || loading;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled: off, busy: loading }}
    disabled={off} onPress={onPress}
    style={({ pressed }) => [S.action, secondary && S.secondary, off && S.disabled, pressed && S.pressed]}>
    <Text style={[S.actionText, secondary && S.secondaryText]}>{loading ? loadingLabel : children}</Text>
  </Pressable>;
}

export function DevicesPage({ go, title, busy = false, children }) {
  const insets = useSafeInsets();
  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver a Tienda" disabled={busy}
          onPress={() => go('panel')}
          style={({ pressed }) => [S.back, busy && S.disabled, pressed && S.pressed]}>
          <AccountIcon name="back" /><Text style={S.backText}>Tienda</Text>
        </Pressable>
        <Text accessibilityRole="header" style={S.title}>{title}</Text>
        <BranchSwitcher appearance="home" />
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function DevicesSection({ title, count, children }) {
  return <View style={D.section}>
    <View style={D.sectionHead}>
      <Text accessibilityRole="header" style={D.sectionTitle}>{title}</Text>
      {count ? <Text style={D.sectionCount}>{count}</Text> : null}
    </View>
    <View style={D.group}>{children}</View>
  </View>;
}

export function DeviceRow({ name, detail, status, onPress, separated = false }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`Ver ${name}`}
    onPress={onPress}
    style={({ pressed }) => [D.row, separated && D.separator, pressed && S.pressed]}>
    <View style={S.icon}><AccountIcon name="equipment" /></View>
    <View style={D.rowBody}>
      <Text style={D.name}>{name}</Text>
      {detail ? <Text style={D.detail}>{detail}</Text> : null}
    </View>
    {status ? <View style={[D.badge, status.tone === 'offline' && D.badgeOffline, status.unknown && D.badgeUnknown]}>
      {status.tone === 'offline' ? <CloudOffIcon color={T.warning} size={16} /> : null}
      <Text style={[D.badgeText, status.tone === 'offline' && D.badgeOfflineText, status.unknown && D.badgeUnknownText]}>
        {status.label}
      </Text>
    </View> : null}
    <ArrowUpRight />
  </Pressable>;
}

export function DevicesNotice({ title, children, tone }) {
  return <View style={[S.notice, tone === 'error' && S.noticeError, tone === 'warning' && S.noticeWarning]}
    accessibilityLiveRegion="polite">
    <Text style={[S.noticeTitle, tone === 'error' && S.noticeErrorTitle, tone === 'warning' && S.noticeWarningTitle]}>{title}</Text>
    {children ? <Text style={S.detail}>{children}</Text> : null}
  </View>;
}

export function FilterChips({ items, selected, onSelect }) {
  return <View style={D.chips}>
    {items.map(item => {
      const active = selected === item.id;
      return <Pressable key={item.id} accessibilityRole="button"
        accessibilityLabel={active ? `${item.label}, filtro elegido` : item.label}
        accessibilityState={{ selected: active }}
        onPress={() => onSelect(item.id)}
        style={({ pressed }) => [D.chip, active && D.chipSelected, pressed && S.pressed]}>
        <Text style={[D.chipText, active && D.chipTextSelected]}>{item.label}</Text>
      </Pressable>;
    })}
  </View>;
}

export function DevicesPager({ page, totalPages, onPrevious, onNext }) {
  if (totalPages <= 1) return null;
  return <View style={D.pager}>
    <Pressable accessibilityRole="button" accessibilityLabel="Página anterior" accessibilityState={{ disabled: page <= 1 }}
      disabled={page <= 1} onPress={onPrevious}
      style={({ pressed }) => [D.pagerButton, page <= 1 && S.disabled, pressed && S.pressed]}>
      <Text style={D.chipText}>Anterior</Text>
    </Pressable>
    <Text style={D.pagerText}>Página {page} de {totalPages}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Página siguiente" accessibilityState={{ disabled: page >= totalPages }}
      disabled={page >= totalPages} onPress={onNext}
      style={({ pressed }) => [D.pagerButton, page >= totalPages && S.disabled, pressed && S.pressed]}>
      <Text style={D.chipText}>Siguiente</Text>
    </Pressable>
  </View>;
}

export function DeviceField({ label, ...props }) {
  return <View style={D.field}>
    <Text style={D.fieldLabel}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={T.secondary} style={D.input} {...props} />
  </View>;
}
