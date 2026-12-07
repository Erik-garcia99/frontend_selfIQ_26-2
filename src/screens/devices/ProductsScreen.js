import { useState } from 'react';
import { View } from 'react-native';
import { useDevices } from './DeviceUI';
import { describeError } from '../../utils/errorMessages';
import { useAuth } from '../../context/AuthContext';
import { canManage } from '../../utils/validation';
import { useCatalog } from '../../utils/useCatalog';
import { useDebouncedValue } from '../../utils/useDebouncedValue';
import {
  ProductsPage, ProductsSearch, ProductsSection, ProductRow, ProductNotice,
  ProductsAction, ProductLink, ProductField, ProductSheet,
  CategoryChips, CategorySheet, ProductsPager,
} from './ProductsUI';
import { productsStyles as P } from '../../theme/products';

export default function ProductsScreen({ go, params }) {
  const { branchId } = useDevices();
  const { accessToken } = useAuth();
  return <ProductsWorkspace key={`${branchId}:${accessToken}`} go={go} params={params} />;
}

export function ProductsWorkspace({ go, params }) {
  const d = useDevices();
  const { branchId } = d;
  const { user, accessToken } = useAuth();
  const initial = params?.branchId === branchId ? params : null;
  const [search, setSearch] = useState(typeof initial?.search === 'string' ? initial.search : '');
  const [category, setCategory] = useState(typeof initial?.category === 'string' ? initial.category : '');
  const [page, setPage] = useState(Number.isInteger(initial?.page) && initial.page > 0 ? initial.page : 1);
  const [showCategories, setShowCategories] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const q = useDebouncedValue(search.trim(), 250);
  const catalog = useCatalog({ accessToken, branchId, q, category, page });
  const manage = canManage(user);

  function changeSearch(value) {
    setSearch(value);
    setPage(1);
  }

  function chooseCategory(value) {
    setCategory(value);
    setPage(1);
    setShowCategories(false);
  }

  function closeForm() {
    if (busy) return;
    setShowForm(false);
    setSku('');
    setName('');
    setError('');
  }

  async function create() {
    if (busy || !sku.trim() || !name.trim()) return;
    setBusy(true);
    setError('');
    setSaved('');
    try {
      const result = await d.mutate('createProduct', { sku: sku.trim(), name: name.trim() });
      setSku('');
      setName('');
      setShowForm(false);
      setSaved(`Producto "${result.name}" creado.`);
      setCategory('');
      setSearch('');
      setPage(1);
      catalog.reload();
    } catch (failure) {
      setError(describeError(failure).message);
    } finally {
      setBusy(false);
    }
  }

  // El recuento viene del servidor: nunca es un número de muestra.
  const count = catalog.total === 0 ? ''
    : q || category
      ? `${catalog.total} ${catalog.total === 1 ? 'resultado' : 'resultados'}`
      : `${catalog.total} ${catalog.total === 1 ? 'producto' : 'productos'}`;
  const filtering = Boolean(q || category);

  return <ProductsPage go={go} busy={busy}>
    <ProductsSearch value={search} onChangeText={changeSearch} />

    <CategoryChips categories={catalog.categories} selected={category}
      onSelect={chooseCategory} onMore={() => setShowCategories(true)} />

    {manage ? <ProductLink label="Probar guía con luz" onPress={() => {
      d.setDraft({ controlBack: 'products' });
      go('test-product-light');
    }} /> : null}

    {saved ? <ProductNotice title="Producto creado">{saved}</ProductNotice> : null}

    <ProductsSection title="Catálogo" count={count}>
      {catalog.loading
        ? <ProductNotice title="Cargando catálogo">Estamos consultando los productos de tu tienda.</ProductNotice>
        : catalog.error
          ? <>
            <ProductNotice title="No pudimos cargar el catálogo" tone="error">Revisa tu conexión y vuelve a intentarlo.</ProductNotice>
            <View style={P.pad}><ProductsAction secondary onPress={catalog.reload}>Reintentar</ProductsAction></View>
          </>
          : catalog.items.length === 0
            ? <ProductNotice title={filtering ? 'Ningún producto coincide' : 'Todavía no hay productos'}>
              {filtering ? 'Prueba con otro nombre o categoría.' : 'Cuando agregues productos, aparecerán aquí.'}
            </ProductNotice>
            : <>
              {catalog.items.map((product, index) => <ProductRow key={product.id} product={product} separated={index > 0}
                disabled={busy} onViewLocation={() => {
                  if (busy || !branchId || !product.shelfId) return;
                  go('map-published', { branchId, shelfId: product.shelfId, back: 'products',
                    returnParams: { branchId, search, category, page } });
                }} />)}
              <View style={P.pad}>
                <ProductsPager page={page} totalPages={catalog.totalPages}
                  onPrevious={() => setPage(value => Math.max(1, value - 1))}
                  onNext={() => setPage(value => Math.min(catalog.totalPages, value + 1))} />
              </View>
            </>}
    </ProductsSection>

    <ProductsAction secondary onPress={catalog.reload} disabled={catalog.loading}>Actualizar</ProductsAction>

    {manage ? <>
      <ProductsAction onPress={() => { setShowForm(true); setError(''); setSaved(''); }} disabled={busy}>
        Nuevo producto
      </ProductsAction>
      <ProductSheet visible={showForm} title="Nuevo producto" onClose={closeForm} busy={busy}>
        {error ? <ProductNotice title="No se pudo guardar" tone="error">{error}</ProductNotice> : null}
        <ProductField label="SKU" value={sku} onChangeText={value => { setSku(value); setError(''); }}
          placeholder="Ej. SKU-001" editable={!busy} autoCapitalize="characters" />
        <ProductField label="Nombre del producto" value={name} onChangeText={value => { setName(value); setError(''); }}
          placeholder="Ej. Agua natural 600 ml" editable={!busy} />
        <ProductsAction loading={busy} loadingLabel="Guardando…"
          disabled={busy || !sku.trim() || !name.trim()} onPress={create}>
          Guardar producto
        </ProductsAction>
        <ProductsAction secondary disabled={busy} onPress={closeForm}>Cancelar</ProductsAction>
      </ProductSheet>
    </> : null}

    <CategorySheet visible={showCategories} categories={catalog.categories} selected={category}
      onSelect={chooseCategory} onClose={() => setShowCategories(false)} />

    <ProductNotice title="Sobre el catálogo">
      Los productos son los mismos en todas tus tiendas. Las repisas y luces se configuran por tienda.
    </ProductNotice>
  </ProductsPage>;
}
