import { KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { BottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import BranchSwitcher from '../../components/BranchSwitcher';
import ArrowUpRight from '../../components/ArrowUpRight';
import ChevronDownIcon from '../../components/ChevronDownIcon';
import { useSafeInsets } from '../../components/safeArea';
import { homeTokens as T } from '../../theme/home';
import { shelvesStyles as S } from '../../theme/shelves';
import { productsStyles as P } from '../../theme/products';
import { salePriceLabel } from '../../utils/productForm';

// Botones, avisos y panel comparten estilos con Estantes: el usuario ve los
// mismos controles en pantallas distintas.
export function ProductsAction({ children, onPress, disabled = false, secondary = false, loading = false, loadingLabel = 'Procesando…' }) {
  const off = disabled || loading;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy: loading }}
    disabled={off} onPress={onPress}
    style={({ pressed }) => [S.action, secondary && S.secondary, off && S.disabled, pressed && S.pressed]}>
    <Text style={[S.actionText, secondary && S.secondaryText]}>{loading ? loadingLabel : children}</Text>
  </Pressable>;
}

export function ProductsPage({ go, busy = false, children }) {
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
        <Text accessibilityRole="header" style={S.title}>Productos</Text>
        <BranchSwitcher appearance="home" />
      </View>
      {children}
    </ScrollView>
    <BottomNav go={go} active="panel" appearance="soft" disabled={busy} />
  </View>;
}

export function ProductsSearch({ value, onChangeText }) {
  return <TextInput accessibilityLabel="Buscar productos" value={value} onChangeText={onChangeText}
    placeholder="Buscar por nombre o SKU" placeholderTextColor={T.secondary}
    autoCapitalize="none" style={P.search} />;
}

export function ProductsSection({ title, count, children }) {
  return <View style={P.section}>
    <View style={P.sectionHead}>
      <Text accessibilityRole="header" style={P.sectionTitle}>{title}</Text>
      {count ? <Text style={P.sectionCount}>{count}</Text> : null}
    </View>
    <View style={P.group}>{children}</View>
  </View>;
}

export function ProductRow({ product, separated = false, onViewLocation, onEdit, disabled = false }) {
  return <View style={[P.row, separated && P.separator]}>
    <View style={P.rowBody}>
      <Text style={P.name}>{product.name}</Text>
      <Text style={P.detail}>{product.sku ? `SKU · ${product.sku}` : 'Sin SKU'}</Text>
      <Text style={P.name}>{salePriceLabel(product.salePrice)}</Text>
      {onEdit ? <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${product.name}`}
        disabled={disabled} accessibilityState={{ disabled }} onPress={onEdit}
        style={({ pressed }) => [P.locationLink, disabled && S.disabled, pressed && S.pressed]}>
        <Text style={P.locationText}>Editar producto</Text>
      </Pressable> : null}
      {product.shelfId ? <>
        <Text style={P.detail}>{product.shelfName || 'Estante asociado'}{product.location ? ` · ${product.location}` : ''}</Text>
        {onViewLocation ? <Pressable accessibilityRole="button"
          accessibilityLabel={`Ver ubicación de ${product.name}`} accessibilityState={{ disabled }}
          disabled={disabled} onPress={() => { if (!disabled) onViewLocation(); }}
          style={({ pressed }) => [P.locationLink, disabled && S.disabled, pressed && S.pressed]}>
          <Text style={P.locationText}>Ver ubicación</Text><ArrowUpRight />
        </Pressable> : null}
      </> : <Text style={P.detail}>Sin estante asociado</Text>}
    </View>
    <View style={[P.badge, !product.active && P.badgeInactive]}>
      <Text style={[P.badgeText, !product.active && P.badgeInactiveText]}>
        {product.active ? 'Activo' : 'Inactivo'}
      </Text>
    </View>
  </View>;
}

export function ProductNotice({ title, children, tone }) {
  return <View style={[S.notice, tone === 'error' && S.noticeError, tone === 'warning' && S.noticeWarning]}
    accessibilityLiveRegion="polite">
    <Text style={[S.noticeTitle, tone === 'error' && S.noticeErrorTitle, tone === 'warning' && S.noticeWarningTitle]}>{title}</Text>
    {children ? <Text style={S.detail}>{children}</Text> : null}
  </View>;
}

// Navega a otra pantalla: por eso usa la flecha diagonal y no el icono de
// información, que se reserva para desplegar contenido en el mismo sitio.
export function ProductLink({ label, onPress, disabled = false }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [P.link, disabled && S.disabled, pressed && S.pressed]}>
    <View style={S.icon}><AccountIcon name="light" /></View>
    <Text style={P.linkText}>{label}</Text>
    <ArrowUpRight />
  </Pressable>;
}

// El usuario eligió ver cuatro categorías y un acceso a «Más» con su icono.
export function CategoryChips({ categories = [], selected = '', onSelect, onMore }) {
  if (categories.length === 0) return null;
  const visible = ['Todas', ...categories.slice(0, 4)];
  return <View style={P.chips}>
    {visible.map(category => {
      const value = category === 'Todas' ? '' : category;
      const active = selected === value;
      return <Pressable key={category} accessibilityRole="button" accessibilityState={{ selected: active }}
        accessibilityLabel={active ? `${category}, categoría elegida` : category}
        onPress={() => onSelect(value)}
        style={({ pressed }) => [P.chip, active && P.chipSelected, pressed && S.pressed]}>
        <Text style={[P.chipText, active && P.chipTextSelected]}>{category}</Text>
      </Pressable>;
    })}
    {categories.length > 4 ? <Pressable accessibilityRole="button" accessibilityLabel="Más categorías"
      onPress={onMore} style={({ pressed }) => [P.more, pressed && S.pressed]}>
      <Text style={P.moreText}>Más</Text>
      <ChevronDownIcon />
    </Pressable> : null}
  </View>;
}

export function CategorySheet({ visible, categories = [], selected = '', onSelect, onClose }) {
  const choices = ['Todas', ...categories];
  return <ProductSheet visible={visible} title="Más categorías" onClose={onClose}>
    {choices.map(category => {
      const value = category === 'Todas' ? '' : category;
      const active = selected === value;
      return <Pressable key={category} accessibilityRole="button"
        accessibilityLabel={active ? `${category}, categoría elegida` : category}
        accessibilityState={{ selected: active }}
        onPress={() => onSelect(value)}
        style={({ pressed }) => [P.choice, pressed && S.pressed]}>
        <View style={S.body}>
          <Text style={S.detailName}>{category}</Text>
        </View>
        {active ? <View style={P.badge}><Text style={P.badgeText}>Elegida</Text></View> : null}
      </Pressable>;
    })}
    <View style={{ paddingTop: 16 }}>
      <ProductsAction secondary onPress={onClose}>Cerrar</ProductsAction>
    </View>
  </ProductSheet>;
}

export function ProductsPager({ page, totalPages, onPrevious, onNext }) {
  if (totalPages <= 1) return null;
  return <View style={P.pager}>
    <Pressable accessibilityRole="button" accessibilityLabel="Página anterior" accessibilityState={{ disabled: page <= 1 }}
      disabled={page <= 1} onPress={onPrevious}
      style={({ pressed }) => [P.pagerButton, page <= 1 && S.disabled, pressed && S.pressed]}>
      <Text style={P.chipText}>Anterior</Text>
    </Pressable>
    <Text style={P.pagerText}>Página {page} de {totalPages}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Página siguiente" accessibilityState={{ disabled: page >= totalPages }}
      disabled={page >= totalPages} onPress={onNext}
      style={({ pressed }) => [P.pagerButton, page >= totalPages && S.disabled, pressed && S.pressed]}>
      <Text style={P.chipText}>Siguiente</Text>
    </Pressable>
  </View>;
}

export function ProductField({ label, error, inputRef, ...props }) {
  return <View style={P.field}>
    <Text style={P.fieldLabel}>{label}</Text>
    <TextInput ref={inputRef} accessibilityLabel={label} accessibilityHint={error || undefined}
      placeholderTextColor={T.secondary} style={P.input} {...props} />
    {error ? <Text style={P.fieldError} accessibilityLiveRegion="polite">{error}</Text> : null}
  </View>;
}

export function ProductSupplierChoices({ suppliers, selected, onToggle, disabled }) {
  return suppliers.map(supplier => {
    const checked = selected.includes(supplier.id);
    const off = disabled || (supplier.active === false && !checked);
    return <Pressable key={supplier.id} accessibilityRole="checkbox"
      accessibilityLabel={supplier.name} accessibilityState={{ checked, disabled: off }}
      disabled={off} onPress={() => onToggle(supplier.id)}
      style={({ pressed }) => [P.choice, checked && P.chipSelected, off && S.disabled, pressed && S.pressed]}>
      <Text style={P.linkText}>{supplier.name}{supplier.active === false ? ' · Inactivo' : ''}</Text>
      <Text style={P.locationText}>{checked ? 'Seleccionado' : 'Seleccionar'}</Text>
    </Pressable>;
  });
}

export function ProductSheet({ visible, title, onClose, busy = false, children }) {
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
