import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { peopleService } from '../../services/peopleService';
import { getCatalogProduct, updateCatalogProduct } from '../../services/productService';
import { describeError } from '../../utils/errorMessages';
import { parseSalePrice, productFormErrors } from '../../utils/productForm';
import { ProductField, ProductNotice, ProductsAction, ProductSupplierChoices } from './ProductsUI';
import { productsStyles as P } from '../../theme/products';

export default function ProductEditor({ productId, branchId, accessToken, mutate, onSaved, onCancel, onBusy }) {
  const [form, setForm] = useState({ name: '', sku: '', salePrice: '', supplierIds: [] });
  const [original, setOriginal] = useState(null);
  const [detailError, setDetailError] = useState(false);
  const [detailAttempt, setDetailAttempt] = useState(0);
  const [options, setOptions] = useState({ loading: true, items: [], error: false });
  const [supplierAttempt, setSupplierAttempt] = useState(0);
  const [choosing, setChoosing] = useState(false);
  const [supplierQuery, setSupplierQuery] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const alive = useRef(false);
  const nameRef = useRef(null), skuRef = useRef(null), priceRef = useRef(null);
  const ready = !productId || !!original;

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (!productId) return undefined;
    let current = true;
    getCatalogProduct(accessToken, branchId, productId).then(data => {
      if (!current) return;
      if (data?.id !== productId || !data.updated_at || !Array.isArray(data.suppliers)) throw new Error('not_confirmed');
      setOriginal(data);
      setForm({ name: data.name || '', sku: data.sku || '', salePrice: data.sale_price == null ? '' : String(data.sale_price),
        supplierIds: data.suppliers.map(item => item.id) });
      setDetailError(false);
    }).catch(() => { if (current) setDetailError(true); });
    return () => { current = false; };
  }, [accessToken, branchId, productId, detailAttempt]);

  useEffect(() => {
    let current = true;
    peopleService.listSuppliers({ accessToken, branchId }).then(data => {
      if (!current) return;
      if (!Array.isArray(data?.items)) throw new Error('invalid_suppliers');
      setOptions({ loading: false, items: data.items, error: false });
    }).catch(() => { if (current) setOptions({ loading: false, items: [], error: true }); });
    return () => { current = false; };
  }, [accessToken, branchId, supplierAttempt]);

  function change(field, value) {
    setForm(previous => ({ ...previous, [field]: value }));
    setErrors(previous => ({ ...previous, [field]: '' }));
    setError('');
  }

  async function save() {
    if (lock.current || !ready) return;
    const invalid = productFormErrors(form);
    setErrors(invalid); setError('');
    if (Object.keys(invalid).length) {
      ({ name: nameRef, sku: skuRef, salePrice: priceRef })[Object.keys(invalid)[0]].current?.focus();
      return;
    }
    if (form.supplierIds.length > 1) {
      setError('Este producto tiene más de un proveedor. Elige solo uno antes de guardar.');
      return;
    }
    lock.current = true; setBusy(true); onBusy(true);
    try {
      const payload = { name: form.name.trim(), sku: form.sku.trim(),
        sale_price: parseSalePrice(form.salePrice), supplier_ids: form.supplierIds };
      const result = productId
        ? await updateCatalogProduct(accessToken, branchId, productId, { ...payload, expected_updated_at: original.updated_at })
        : await mutate('createProduct', { name: payload.name, sku: payload.sku, salePrice: payload.sale_price, supplierIds: payload.supplier_ids });
      if (!result?.id) throw new Error('not_confirmed');
      if (productId && (result.id !== productId || result.sale_price == null || !result.updated_at
        || !Array.isArray(result.suppliers) || Number(result.sale_price) !== Number(payload.sale_price))) {
        throw new Error('No pudimos confirmar los cambios del producto.');
      }
      if (alive.current) onSaved(result);
    } catch (failure) {
      if (alive.current) setError(describeError(failure).message);
    } finally {
      lock.current = false;
      if (alive.current) { setBusy(false); onBusy(false); }
    }
  }

  const suppliers = [...options.items];
  for (const item of original?.suppliers || []) {
    if (!suppliers.some(option => option.id === item.id)) suppliers.push(item);
  }
  const selected = suppliers.filter(item => form.supplierIds.includes(item.id));
  const matching = suppliers.filter(item => item.name.toLocaleLowerCase().includes(supplierQuery.trim().toLocaleLowerCase()));
  const dirty = !productId || (ready && (form.name.trim() !== original.name || form.sku.trim() !== original.sku
    || parseSalePrice(form.salePrice) === null || Number(parseSalePrice(form.salePrice)) !== Number(original.sale_price)
    || [...form.supplierIds].sort().join('|') !== original.suppliers.map(item => item.id).sort().join('|')));

  return <>
    {!ready ? <ProductNotice title={detailError ? 'No pudimos cargar el producto' : 'Cargando producto'} /> : null}
    {detailError ? <ProductsAction secondary onPress={() => { setDetailError(false); setDetailAttempt(value => value + 1); }}>Reintentar producto</ProductsAction> : null}
    {ready ? <>
      {error ? <ProductNotice title="No se pudo guardar" tone="error">{error}</ProductNotice> : null}
      <Text style={P.detail}>Nombre, SKU y precio de venta son obligatorios. Los cambios se aplican en todas tus tiendas.</Text>
      <ProductField inputRef={nameRef} label="Nombre del producto" value={form.name} error={errors.name}
        onChangeText={value => change('name', value)} editable={!busy} maxLength={160} />
      <ProductField inputRef={skuRef} label="SKU" value={form.sku} error={errors.sku}
        onChangeText={value => change('sku', value)} editable={!busy} autoCapitalize="characters" maxLength={80} />
      <ProductField inputRef={priceRef} label="Precio de venta" value={form.salePrice} error={errors.salePrice}
        onChangeText={value => change('salePrice', value)} editable={!busy} keyboardType="decimal-pad" />
      <View style={P.field}>
        <Text style={P.fieldLabel}>Proveedor (opcional)</Text>
        <Text style={P.detail}>{selected.length ? `${selected[0].name}${selected[0].active === false ? ' (inactivo)' : ''}` : 'Sin proveedor asociado'}</Text>
        <Text style={P.detail}>Un producto solo puede tener un proveedor. Elegir otro lo reemplaza.</Text>
        <ProductsAction secondary disabled={busy} onPress={() => setChoosing(value => !value)}>
          {choosing ? 'Cerrar lista de proveedores' : 'Elegir proveedor'}
        </ProductsAction>
        {choosing ? <>
          {options.loading ? <ProductNotice title="Cargando proveedores" /> : null}
          {options.error ? <>
            <ProductNotice title="No pudimos cargar los proveedores" tone="error">Puedes reintentar sin perder lo que escribiste.</ProductNotice>
            <ProductsAction secondary disabled={busy} onPress={() => {
              setOptions(previous => ({ ...previous, loading: true, error: false }));
              setSupplierAttempt(value => value + 1);
            }}>Reintentar proveedores</ProductsAction>
          </> : !options.loading ? <>
            <ProductField label="Buscar proveedores" value={supplierQuery} onChangeText={setSupplierQuery} editable={!busy} />
            {matching.length ? <ProductSupplierChoices suppliers={matching} selected={form.supplierIds} disabled={busy}
              onToggle={id => change('supplierIds', form.supplierIds.includes(id) ? [] : [id])} />
              : <ProductNotice title={supplierQuery.trim() ? 'Ningún proveedor coincide' : 'No hay proveedores registrados'}>
                {supplierQuery.trim() ? 'Prueba con otro nombre.' : 'Puedes guardar sin proveedor. Los proveedores se agregan en Tienda → Personas.'}
              </ProductNotice>}
          </> : null}
        </> : null}
      </View>
      <ProductsAction loading={busy} loadingLabel="Guardando…" disabled={busy || (productId && !dirty)} onPress={save}>
        {productId ? 'Guardar cambios' : 'Guardar producto'}
      </ProductsAction>
    </> : null}
    <ProductsAction secondary disabled={busy} onPress={onCancel}>Cancelar</ProductsAction>
  </>;
}
