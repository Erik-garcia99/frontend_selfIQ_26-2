import { KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import BranchSwitcher from '../../components/BranchSwitcher';
import DetailsIcon from '../../components/DetailsIcon';
import { useSafeInsets } from '../../components/safeArea';
import { homeTokens as T } from '../../theme/home';
import { shelvesStyles as S } from '../../theme/shelves';
import { promotionsStyles as P } from '../../theme/promotions';
import { PROMOTION_KINDS, STATUS_LABELS } from '../../utils/promotionModel';

export function PromotionsAction({
  children, onPress, disabled = false, secondary = false, danger = false,
  loading = false, loadingLabel = 'Procesando…',
}) {
  const off = disabled || loading;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy: loading }}
    disabled={off} onPress={onPress}
    style={({ pressed }) => [S.action, secondary && S.secondary, danger && S.noticeError,
      off && S.disabled, pressed && S.pressed]}>
    <Text style={[S.actionText, secondary && S.secondaryText, danger && S.noticeErrorTitle]}>
      {loading ? loadingLabel : children}
    </Text>
  </Pressable>;
}

export function PromotionsPage({ go, busy = false, children }) {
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
        <Text accessibilityRole="header" style={S.title}>Promociones</Text>
        <BranchSwitcher appearance="home" />
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function PromotionsSearch({ value, onChangeText }) {
  return <TextInput accessibilityLabel="Buscar promociones" value={value} onChangeText={onChangeText}
    placeholder="Buscar por producto o mensaje" placeholderTextColor={T.secondary}
    autoCapitalize="none" style={P.search} />;
}

export function PromotionFilters({ selected, onSelect }) {
  return <View style={P.filters}>
    {[{ value: '', label: 'Vigentes' },
      { value: 'draft', label: 'Borradores' },
      { value: 'published', label: 'Publicadas' },
      { value: 'cancelled', label: 'Canceladas' }].map(filter => {
      const active = selected === filter.value;
      return <Pressable key={filter.value || 'current'} accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={active ? `${filter.label}, filtro elegido` : filter.label}
        onPress={() => onSelect(filter.value)}
        style={({ pressed }) => [P.chip, active && P.chipSelected, pressed && S.pressed]}>
        <Text style={[P.chipText, active && P.chipTextSelected]}>{filter.label}</Text>
      </Pressable>;
    })}
  </View>;
}

export function PromotionsSection({ title, count, children }) {
  return <View style={P.section}>
    <View style={P.sectionHead}>
      <Text accessibilityRole="header" style={P.sectionTitle}>{title}</Text>
      {count ? <Text style={P.sectionCount}>{count}</Text> : null}
    </View>
    <View style={P.list}>{children}</View>
  </View>;
}

export function PromotionStatusBadge({ status }) {
  return <View style={[P.badge, status === 'draft' && P.badgeDraft, status === 'cancelled' && P.badgeCancelled]}>
    <Text style={[P.badgeText, status === 'draft' && P.badgeDraftText,
      status === 'cancelled' && P.badgeCancelledText]}>
      {STATUS_LABELS[status] || 'Sin estado'}
    </Text>
  </View>;
}

export function PromotionRow({ promotion, expanded, onToggle, separated = false, children }) {
  return <View style={[P.row, separated && P.separator]}>
    <Pressable accessibilityRole="button"
      accessibilityLabel={`${promotion.product_name || 'Promoción'}, ${STATUS_LABELS[promotion.status] || ''}`}
      accessibilityState={{ expanded }}
      onPress={onToggle}
      style={({ pressed }) => [P.rowHead, pressed && S.pressed]}>
      <View style={P.rowBody}>
        <Text style={P.product}>{promotion.product_name || 'Producto sin nombre'}</Text>
        <Text style={P.meta}>{promotion.kind_label || promotion.kind}</Text>
      </View>
      <PromotionStatusBadge status={promotion.status} />
      <DetailsIcon />
    </Pressable>
    {expanded ? <View style={P.expanded}>{children}</View> : null}
  </View>;
}

export function PromotionNotice({ title, children, tone }) {
  return <View style={[S.notice, tone === 'error' && S.noticeError, tone === 'warning' && S.noticeWarning]}
    accessibilityLiveRegion="polite">
    <Text style={[S.noticeTitle, tone === 'error' && S.noticeErrorTitle,
      tone === 'warning' && S.noticeWarningTitle]}>{title}</Text>
    {children ? <Text style={S.detail}>{children}</Text> : null}
  </View>;
}

export function PromotionField({ label, hint, error, ...props }) {
  return <View style={P.field}>
    <Text style={P.fieldLabel}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={T.secondary}
      style={[P.input, error && P.inputError]} {...props} />
    {error ? <Text accessibilityRole="alert" style={P.fieldError}>{error}</Text>
      : hint ? <Text style={P.fieldHint}>{hint}</Text> : null}
  </View>;
}

export function PromotionSheet({ visible, title, onClose, busy = false, children }) {
  const insets = useSafeInsets();
  const close = () => { if (!busy) onClose(); };
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={insets.top} style={{ flex: 1 }}>
      <Pressable style={S.sheetBackdrop} onPress={close} accessible={false}>
        <Pressable style={S.sheetPanel} onPress={event => event.stopPropagation()} accessible={false} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="none"
            contentContainerStyle={[S.sheetContent, { paddingBottom: 24 + insets.bottom }]}>
            <Text accessibilityRole="header" style={S.sheetTitle}>{title}</Text>
            <View style={S.changes}>{children}</View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  </Modal>;
}

export function KindChips({ selected, onSelect }) {
  return <View style={P.kindGrid}>
    {PROMOTION_KINDS.map(kind => {
      const active = selected === kind.value;
      return <Pressable key={kind.value} accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={active ? `${kind.label}, tipo elegido` : kind.label}
        onPress={() => onSelect(kind.value)}
        style={({ pressed }) => [P.kindChip, active && P.kindChipSelected, pressed && S.pressed]}>
        <Text style={[P.kindChipText, active && P.kindChipTextSelected]}>{kind.label}</Text>
      </Pressable>;
    })}
  </View>;
}

// Búsqueda de producto real contra el catálogo existente. Componente puro:
// las consultas viven en la pantalla para no duplicar hooks en el panel.
export function PromotionProductPicker({
  search = '', onChangeSearch, products = [], loading = false, error = '',
  selected, onSelect, disabled = false,
}) {
  if (selected) {
    return <View style={P.selected}>
      <View style={P.selectedBody}>
        <Text style={P.selectedName}>{selected.name}</Text>
        {selected.sku ? <Text style={P.selectedDetail}>SKU · {selected.sku}</Text> : null}
      </View>
      <PromotionsAction secondary disabled={disabled} onPress={() => onSelect(null)}>Elegir otro</PromotionsAction>
    </View>;
  }

  return <View style={P.picker}>
    <TextInput accessibilityLabel="Buscar producto" value={search} onChangeText={onChangeSearch}
      placeholder="Buscar producto por nombre o SKU" placeholderTextColor={T.secondary}
      autoCapitalize="none" style={P.input} editable={!disabled} />
    {loading
      ? <Text style={P.hint}>Buscando productos…</Text>
      : error
        ? <Text style={P.fieldError}>No pudimos cargar el catálogo. Intenta de nuevo.</Text>
        : products.length === 0
          ? <Text style={P.hint}>Ningún producto coincide.</Text>
          : products.map(product => <Pressable key={product.id} accessibilityRole="button"
            accessibilityLabel={`Elegir ${product.name}`} disabled={disabled || product.active === false}
            accessibilityState={{ disabled: disabled || product.active === false }}
            onPress={() => onSelect({ id: product.id, name: product.name, sku: product.sku })}
            style={({ pressed }) => [P.pickerRow, product.active === false && S.disabled, pressed && S.pressed]}>
            <View style={{ flex: 1 }}>
              <Text style={P.pickerName}>{product.name}</Text>
              {product.sku ? <Text style={P.pickerDetail}>SKU · {product.sku}</Text> : null}
            </View>
            {product.active === false ? <Text style={P.pickerDetail}>Inactivo</Text> : null}
          </Pressable>)}
  </View>;
}

export function PromotionsPager({ page, totalPages, onPrevious, onNext }) {
  if (totalPages <= 1) return null;
  return <View style={P.pager}>
    <Pressable accessibilityRole="button" accessibilityLabel="Página anterior"
      accessibilityState={{ disabled: page <= 1 }} disabled={page <= 1} onPress={onPrevious}
      style={({ pressed }) => [P.pagerButton, page <= 1 && S.disabled, pressed && S.pressed]}>
      <Text style={P.chipText}>Anterior</Text>
    </Pressable>
    <Text style={P.pagerText}>Página {page} de {totalPages}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Página siguiente"
      accessibilityState={{ disabled: page >= totalPages }} disabled={page >= totalPages} onPress={onNext}
      style={({ pressed }) => [P.pagerButton, page >= totalPages && S.disabled, pressed && S.pressed]}>
      <Text style={P.chipText}>Siguiente</Text>
    </Pressable>
  </View>;
}
