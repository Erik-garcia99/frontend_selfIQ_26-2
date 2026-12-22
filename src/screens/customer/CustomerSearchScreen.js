import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { ClientBottomNav } from '../../components/layout';
import { AccountIcon } from '../../components/account';
import BranchSelector from '../../components/BranchSelector';
import { useSafeInsets } from '../../components/safeArea';
import { getCustomerCategories, getCustomerProducts } from '../../services/customerService';
import { getFavorites, saveFavorite, removeFavorite } from '../../services/favoriteService';
import { guideMessage } from '../../services/guideService';
import { useCustomerBranches } from '../../utils/useCustomerBranches';
import { CategoryChips, CategorySheet, ProductSheet, ProductsPager } from '../devices/ProductsUI';
import { guideIsOpen } from '../devices/guideControl';
import { useCustomerGuide } from './useCustomerGuide';
import { SearchAction, SearchIcon, SearchLoading, SearchNotice, SearchProductRow } from './CustomerSearchUI';
import { customerSearchStyles as S, customerSearchTokens as C } from '../../theme/customerSearch';

const PAGE_SIZE = 5;
function withoutNoticeTarget(filters) {
  const next = { ...filters };
  delete next.productId;
  return next;
}

// El endpoint no filtra por estante. Solo en ese recorrido se consultan todas
// las páginas antes de filtrar/paginar; una página vacía no prueba un estante vacío.
export async function loadSearchProducts(token, branchId, filters, isCurrent = () => true) {
  const { query, category, page, shelfId } = filters;
  const options = { q: query, category, page: shelfId ? 1 : page, pageSize: shelfId ? 50 : PAGE_SIZE };
  if (filters.productId) options.productId = filters.productId;
  const first = await getCustomerProducts(token, branchId, options);
  if (!shelfId || !isCurrent()) return first;
  let items = first.items || [];
  for (let n = 2; n <= first.total_pages; n++) {
    if (!isCurrent()) return null;
    const next = await getCustomerProducts(token, branchId, { ...options, page: n });
    items = items.concat(next.items || []);
  }
  const matching = items.filter(item => String(item.shelf_id) === String(shelfId));
  return { items: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total_pages: Math.max(1, Math.ceil(matching.length / PAGE_SIZE)) };
}

export default function CustomerSearchScreen({ go, back, params, favoritesOnly = false }) {
  const { accessToken } = useAuth();
  const insets = useSafeInsets();
  // Un enlace a un producto/estante conserva su destino, no es una pestaña genérica.
  const branchState = useCustomerBranches(accessToken, params?.branchId, !!(params?.productId || params?.shelfId));
  const { branches, branchId, loadingBranches: branchLoading, branchError, reloadBranches } = branchState;
  const [filters, setFilters] = useState({
    query: params?.query || '', category: params?.category || '',
    page: params?.page || 1, shelfId: params?.shelfId || null,
    ...(params?.productId ? { productId: params.productId } : {}),
  });
  const [draftQuery, setDraftQuery] = useState(params?.query || '');
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState(false);
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const [categorySheet, setCategorySheet] = useState(false);
  const [result, setResult] = useState({ items: [], total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const guide = useCustomerGuide(accessToken, branchId);
  const favoriteLock = useRef(false);
  const alive = useRef(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [favoriteError, setFavoriteError] = useState('');
  const [favoriteOverrides, setFavoriteOverrides] = useState({});
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, [accessToken]);

  async function toggleFavorite(product) {
    if (favoriteLock.current) return;
    favoriteLock.current = true;
    setFavoriteBusy(true); setFavoriteError('');
    const selected = favoriteOverrides[product.id] ?? product.is_favorite;
    try {
      if (selected) await removeFavorite(accessToken, product.id);
      else await saveFavorite(accessToken, product.id);
      if (!alive.current) return;
      setFavoriteOverrides(previous => ({ ...previous, [product.id]: !selected }));
      if (favoritesOnly) setAttempt(value => value + 1);
    } catch {
      if (alive.current) setFavoriteError('No pudimos confirmar el cambio en favoritos. Intenta de nuevo.');
    } finally {
      favoriteLock.current = false;
      if (alive.current) setFavoriteBusy(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters(previous => previous.query === draftQuery ? previous : { ...withoutNoticeTarget(previous), query: draftQuery, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [draftQuery]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setCategories([]); setCategoryError(false);
      if (!accessToken || !branchId) return;
      try {
        const data = await getCustomerCategories(accessToken, branchId);
        if (active) setCategories(data.categories || []);
      } catch {
        if (active) setCategoryError(true);
      }
    });
    return () => { active = false; };
  }, [accessToken, branchId, categoryAttempt]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setResult({ items: [], total_pages: 1, filters, branchId }); setError(false);
      if (!accessToken || !branchId) { setLoading(false); return; }
      setLoading(true);
      try {
        const data = favoritesOnly
          ? await getFavorites(accessToken, branchId, { q: filters.query, category: filters.category, page: filters.page, pageSize: PAGE_SIZE })
          : await loadSearchProducts(accessToken, branchId, filters, () => active);
        if (active && data) {
          if (filters.page > data.total_pages) {
            setFilters(previous => ({ ...previous, page: Math.max(1, data.total_pages) }));
          } else {
            setResult({ ...data, filters, branchId });
          }
        }
      } catch {
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => { active = false; };
  }, [accessToken, branchId, filters, attempt, favoritesOnly]);

  const selectedBranch = branches.find(item => item.id === branchId);
  const noticeBranchMissing = !!filters.productId && !!params?.branchId && !branchLoading && !branchError
    && !branches.some(item => item.id === params.branchId);
  const ready = !!selectedBranch && !branchError && !branchLoading && !noticeBranchMissing;
  const currentResult = result.filters === filters && result.branchId === branchId;
  const searching = loading || !currentResult || draftQuery !== filters.query;
  const chooseCategory = category => {
    setFilters(previous => ({ ...withoutNoticeTarget(previous), category, page: 1 }));
    setCategorySheet(false);
  };
  const chooseBranch = id => {
    if (branchState.selectBranch(id) === false) return false;
    if (id !== branchId) {
      setDraftQuery(''); setCategories([]); setCategoryError(false);
      setFilters({ query: '', category: '', shelfId: null, page: 1 });
    }
    return true;
  };
  const openMap = product => {
    go('map', { shelfId: product.shelf_id, branchId },
      { ...filters, query: draftQuery, branchId });
  };
  const active = guide.guide;
  const state = active?.state;
  const open = guideIsOpen(state);
  const guideTitle = guide.busy ? 'Consultando guía…' : state?.closing ? 'Apagando la guía…'
    : open ? 'Guía con luz' : state ? 'Estado de la guía' : 'Preparando la guía';

  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={back}
          style={({ pressed }) => [S.back, pressed && S.pressed]}>
          <AccountIcon name="back" /><Text style={S.backText}>Volver</Text>
        </Pressable>
        <Text accessibilityRole="header" style={S.title}>{favoritesOnly ? 'Favoritos' : 'Buscar'}</Text>
      </View>
      {noticeBranchMissing ? <SearchNotice title="La tienda de este aviso ya no está disponible"
        action={<SearchAction onPress={() => setFilters(previous => ({ ...withoutNoticeTarget(previous), page: 1 }))}>Buscar en otra tienda</SearchAction>} />
        : <BranchSelector appearance="home" {...branchState} selectBranch={chooseBranch} />}
      {branchError ? <SearchNotice title="No pudimos cargar las tiendas" error
        onRetry={reloadBranches}>Intenta de nuevo para consultar el catálogo.</SearchNotice> : null}
      {!branchLoading && !branchError && !branches.length ? <SearchNotice title="No hay tiendas disponibles" /> : null}
      <View style={S.search}>
        <SearchIcon name="search" />
        <TextInput accessibilityLabel="Buscar productos" placeholder="Buscar productos…" placeholderTextColor={C.secondary}
          autoCapitalize="none" autoCorrect={false} returnKeyType="search" value={draftQuery} onChangeText={setDraftQuery}
          editable={ready} style={S.input} onSubmitEditing={() => setFilters(previous => ({ ...withoutNoticeTarget(previous), query: draftQuery, page: 1 }))} />
        {draftQuery ? <Pressable accessibilityRole="button" accessibilityLabel="Borrar búsqueda"
          onPress={() => setDraftQuery('')} style={S.iconButton}><SearchIcon name="close" /></Pressable> : null}
      </View>
      {ready ? <>
        <CategoryChips categories={categories} selected={filters.category} onSelect={chooseCategory} onMore={() => setCategorySheet(true)} />
        {filters.category && !categories.slice(0, 4).includes(filters.category) ? <Text style={S.detail}>Categoría: {filters.category}</Text> : null}
        {categoryError ? <SearchNotice title="No pudimos cargar las categorías" error
          onRetry={() => setCategoryAttempt(value => value + 1)}>Puedes seguir buscando por nombre.</SearchNotice> : null}
        {filters.shelfId ? <View style={S.destination}>
          <Text style={S.detail}>Productos del estante seleccionado</Text>
          <SearchAction secondary onPress={() => setFilters(previous => ({ ...previous, shelfId: null, page: 1 }))}>Ver todos los estantes</SearchAction>
        </View> : null}
        {filters.productId ? <View style={S.destination}>
          <Text style={S.detail}>Producto del aviso</Text>
          <SearchAction secondary onPress={() => setFilters(previous => ({ ...withoutNoticeTarget(previous), page: 1 }))}>Ver todo el catálogo</SearchAction>
        </View> : null}
        <Text accessibilityRole="header" style={S.section}>{filters.query ? 'Resultados de búsqueda' : favoritesOnly ? 'Tus productos guardados' : 'Productos'}</Text>
        {favoriteError ? <SearchNotice title="Revisa tus favoritos" error>{favoriteError}</SearchNotice> : null}
        {error && currentResult ? <SearchNotice title="No pudimos cargar los productos" error onRetry={() => setAttempt(value => value + 1)}>
          Revisa tu conexión e intenta de nuevo.
        </SearchNotice> : searching ? <SearchLoading>Buscando productos…</SearchLoading>
          : result.items.length ? <View style={S.group}>{result.items.map((product, index) => <SearchProductRow
            key={product.id} product={{ ...product, is_favorite: favoriteOverrides[product.id] ?? product.is_favorite }}
            favoriteBusy={favoriteBusy} onFavorite={() => toggleFavorite(product)}
            separated={index > 0} onMap={() => openMap(product)} onGuide={() => guide.start(product)} />)}</View>
            : <SearchNotice title={filters.productId ? 'Este producto ya no está disponible en el catálogo' : filters.query || filters.category ? 'Ningún producto coincide' : favoritesOnly ? 'Aún no tienes favoritos' : 'No hay productos para mostrar'}
              action={favoritesOnly ? <SearchAction onPress={() => go('search', { branchId })}>Buscar productos</SearchAction> : null}>
              {filters.query || filters.category ? 'Prueba con otra palabra o cambia la categoría.' : favoritesOnly
                ? 'Guarda productos desde Buscar para tenerlos a mano.' : 'No encontramos productos en esta selección.'}
            </SearchNotice>}
        {!error && !searching ? <ProductsPager page={filters.page} totalPages={result.total_pages}
          onPrevious={() => setFilters(previous => ({ ...previous, page: previous.page - 1 }))}
          onNext={() => setFilters(previous => ({ ...previous, page: previous.page + 1 }))} /> : null}
      </> : null}
    </ScrollView>
    <ClientBottomNav go={next => go(next, { branchId }, { ...filters, query: draftQuery, branchId })}
      active={favoritesOnly ? 'favorites' : 'search'} appearance="soft" />
    <CategorySheet visible={categorySheet} categories={categories} selected={filters.category} onSelect={chooseCategory} onClose={() => setCategorySheet(false)} />
    <ProductSheet visible={!!active} title={guideTitle} onClose={guide.close} busy={guide.busy}>
      {active ? <>
        <Text style={S.name}>{active.product.name}</Text>
        <View style={S.destination}>
          <Text style={S.detail}>Destino</Text>
          <Text style={S.name}>{state?.location?.shelfName || active.product.shelf_name || 'Ubicación sin informar'}</Text>
          {state?.location?.reference || active.product.location_label ? <Text style={S.detail}>{state?.location?.reference || active.product.location_label}</Text> : null}
        </View>
        {guide.busy ? <SearchLoading>Espera un momento…</SearchLoading> : null}
        {guide.error ? <SearchNotice title="Revisa la guía" error>{guide.error}</SearchNotice> : null}
        {state ? <Text accessibilityLiveRegion="polite" style={state.reason === 'off_unverified' ? S.errorText : S.detail}>{guideMessage(state)}</Text> : null}
        {state?.status === 'active' && !state.closing && Number.isFinite(state.remainingSeconds)
          ? <Text style={S.detail}>Tiempo estimado restante: {state.remainingSeconds} s</Text> : null}
        {!state && !guide.busy ? <SearchAction onPress={guide.retry}>Reintentar guía</SearchAction> : null}
        {open ? <>
          <SearchAction busy={guide.busy} disabled={state.closing} onPress={() => guide.finish(true)}>Ya lo encontré</SearchAction>
          <SearchAction secondary busy={guide.busy} disabled={state.closing} onPress={() => guide.finish(false)}>Cancelar guía</SearchAction>
        </> : <SearchAction secondary busy={guide.busy} onPress={guide.close}>Cerrar</SearchAction>}
      </> : null}
    </ProductSheet>
  </View>;
}
