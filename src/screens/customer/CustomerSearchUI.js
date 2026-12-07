import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import ArrowUpRight from '../../components/ArrowUpRight';
import HeartIcon from '../../components/HeartIcon';
import { AccountIcon } from '../../components/account';
import { customerSearchStyles as S, customerSearchTokens as C } from '../../theme/customerSearch';

const PATHS = {
  search: ['M21 21l-5-5', 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14'],
  close: ['M6 6l12 12', 'M6 18L18 6'],
  available: ['M5 12l4 4L19 6'],
  low: ['M12 4v10', 'M12 19h.01'],
  out_of_stock: ['M6 6l12 12', 'M6 18L18 6'],
  no_data: ['M5 12h2', 'M11 12h2', 'M17 12h2'],
};
export function SearchIcon({ name, color = C.primary }) {
  return <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color}
    strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" accessible={false}>
    {(PATHS[name] || PATHS.no_data).map(d => <Path key={d} d={d} />)}
  </Svg>;
}

export function SearchAction({ children, label, onPress, secondary = false, disabled = false, busy = false }) {
  const off = disabled || busy;
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: off, busy }} disabled={off} onPress={onPress}
    style={({ pressed }) => [S.action, secondary && S.secondary, off && S.disabled, pressed && S.pressed]}>
    <Text style={[S.actionText, secondary && S.secondaryText]}>{children}</Text>
  </Pressable>;
}

export function SearchNotice({ title, children, error = false, onRetry, action }) {
  return <View style={[S.notice, error && S.error]} accessibilityLiveRegion="polite">
    <Text style={S.name}>{title}</Text>
    {children ? <Text style={error ? S.errorText : S.detail}>{children}</Text> : null}
    {onRetry ? <SearchAction secondary onPress={onRetry}>Reintentar</SearchAction> : null}
    {action}
  </View>;
}

export function SearchLoading({ children }) {
  return <View style={S.busy} accessibilityLiveRegion="polite">
    <ActivityIndicator color={C.primary} /><Text style={S.detail}>{children}</Text>
  </View>;
}

const AVAILABILITY = {
  available: ['Disponible en repisa', C.availableInk, C.availableSoft],
  low: ['Disponibilidad baja', C.warningInk, C.warningSoft],
  out_of_stock: ['Agotado en repisa', C.errorInk, C.errorSoft],
  no_data: ['Sin información reciente', C.secondary, C.soft],
};

export function productPrice(value) {
  if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) || Number(value) < 0) return null;
  return Number(value).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
}

export function SearchProductRow({ product: p, separated, onMap, onGuide, onFavorite, favoriteBusy = false }) {
  const key = Object.hasOwn(AVAILABILITY, p.availability) ? p.availability : 'no_data';
  const [label, ink, backgroundColor] = AVAILABILITY[key];
  const price = productPrice(p.sale_price);
  return <View style={[S.row, separated && S.separator]}>
    <View style={S.top}>
      <View style={S.productBody}>
        <Text style={S.name}>{p.name}</Text>
        {p.category ? <Text style={S.detail}>{p.category}</Text> : null}
      </View>
      <Text style={price ? S.price : S.detail}>{price || 'Precio sin informar'}</Text>
      {onFavorite ? <Pressable accessibilityRole="button"
        accessibilityLabel={`${p.is_favorite ? 'Quitar de' : 'Agregar a'} favoritos: ${p.name}`}
        accessibilityState={{ selected: !!p.is_favorite, disabled: favoriteBusy, busy: favoriteBusy }}
        disabled={favoriteBusy} onPress={onFavorite}
        style={({ pressed }) => [S.iconButton, favoriteBusy && S.disabled, pressed && S.pressed]}>
        <HeartIcon selected={!!p.is_favorite} />
      </Pressable> : null}
    </View>
    <View style={[S.badge, { backgroundColor }]}>
      <SearchIcon name={key} color={ink} />
      <Text style={[S.badgeText, { color: ink }]}>{key === 'no_data' ? label : p.availability_label || label}</Text>
    </View>
    <View style={S.location}>
      <AccountIcon name="shelves" />
      <Text style={[S.detail, S.body]}>{[p.shelf_name, p.location_label].filter(Boolean).join(' · ') || 'Ubicación sin informar'}</Text>
    </View>
    <View style={S.actions}>
      {p.shelf_id ? <Pressable accessibilityRole="button" accessibilityLabel={`Ver ubicación de ${p.name}`}
        onPress={onMap} style={({ pressed }) => [S.link, pressed && S.pressed]}>
        <Text style={S.linkText}>Ver ubicación</Text><ArrowUpRight />
      </Pressable> : null}
      {p.has_guide && key !== 'out_of_stock' ? <SearchAction label={`Guíame a ${p.name}`} onPress={onGuide}>Guíame</SearchAction> : null}
    </View>
    {key === 'out_of_stock' ? <Text style={S.detail}>Consulta con el personal de la tienda.</Text> : null}
  </View>;
}
