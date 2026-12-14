import { useState } from 'react';
import { Text, View } from 'react-native';
import { useDevices } from '../../context/DeviceContext';
import { useAuth } from '../../context/AuthContext';
import { canManagePromotions } from '../../utils/validation';
import { useDebouncedValue } from '../../utils/useDebouncedValue';
import { useCatalog } from '../../utils/useCatalog';
import { usePromotions } from '../../utils/usePromotions';
import { describeError } from '../../utils/errorMessages';
import {
  buildPromotionPayload, describeConditions, emptyPromotionForm, formFromPromotion,
  formatRange, kindNeeds, validatePromotionForm,
} from '../../utils/promotionModel';
import {
  createPromotion, updatePromotion, publishPromotion, cancelPromotion,
} from '../../services/promotionService';
import {
  KindChips, PromotionField, PromotionFilters, PromotionNotice, PromotionRow,
  PromotionsAction, PromotionsPage, PromotionsPager, PromotionsSearch, PromotionsSection,
  PromotionSheet, PromotionProductPicker,
} from './PromotionsUI';
import { promotionsStyles as P } from '../../theme/promotions';

export default function PromotionsScreen({ go }) {
  const { branchId } = useDevices();
  const { accessToken } = useAuth();
  return <PromotionsWorkspace key={`${branchId}:${accessToken}`} go={go} />;
}

export function PromotionsWorkspace({ go }) {
  const { branchId } = useDevices();
  const { user, accessToken } = useAuth();
  const manage = canManagePromotions(user);

  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(search.trim(), 250);
  const list = usePromotions({ accessToken, branchId, q, status, page });

  const [expandedId, setExpandedId] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState(null);

  const [form, setForm] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Búsqueda de productos solo mientras el panel está abierto. Las consultas
  // viven aquí, no en el selector, para no montar hooks dentro de la lista.
  const [productSearch, setProductSearch] = useState('');
  const [relatedSearch, setRelatedSearch] = useState('');
  const productQuery = useDebouncedValue(productSearch.trim(), 250);
  const relatedQuery = useDebouncedValue(relatedSearch.trim(), 250);
  const productCatalog = useCatalog({
    accessToken, branchId, q: productQuery, category: '', page: 1,
    enabled: Boolean(form) && !form?.productId,
  });
  const relatedCatalog = useCatalog({
    accessToken, branchId, q: relatedQuery, category: '', page: 1,
    enabled: Boolean(form) && kindNeeds(form?.kind).includes('related_product_id') && !form?.relatedProductId,
  });

  function changeFilter(value) {
    setStatus(value);
    setPage(1);
    setExpandedId('');
    setConfirm(null);
  }

  function changeSearch(value) {
    setSearch(value);
    setPage(1);
    setExpandedId('');
    setConfirm(null);
  }

  function openCreate() {
    setForm(emptyPromotionForm());
    setFormErrors({});
    setFormError('');
    setProductSearch('');
    setRelatedSearch('');
    setNotice(null);
  }

  function openEdit(promotion) {
    setForm(formFromPromotion(promotion));
    setFormErrors({});
    setFormError('');
    setProductSearch('');
    setRelatedSearch('');
    setNotice(null);
  }

  function closeForm() {
    if (saving) return;
    setForm(null);
    setFormErrors({});
    setFormError('');
    setProductSearch('');
    setRelatedSearch('');
  }

  function updateForm(patch) {
    setForm(current => (current ? { ...current, ...patch } : current));
    setFormErrors({});
    setFormError('');
  }

  async function save() {
    if (saving || !form) return;
    const errors = validatePromotionForm(form);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setSaving(true);
    setFormError('');
    try {
      const payload = buildPromotionPayload(form);
      if (form.mode === 'edit') {
        await updatePromotion(accessToken, branchId, form.id, { ...payload, version: form.version });
      } else {
        await createPromotion(accessToken, branchId, payload);
      }
      setNotice(form.mode === 'edit'
        ? { title: 'Promoción actualizada', text: 'Los cambios se guardaron.' }
        : { title: 'Promoción creada', text: 'Quedó como borrador. Publícala cuando esté lista.' });
      setForm(null);
      setFormErrors({});
      list.reload();
    } catch (failure) {
      setFormError(describeError(failure).message);
    } finally {
      setSaving(false);
    }
  }

  async function act(promotion, action) {
    if (busyId) return;
    setBusyId(promotion.id);
    setNotice(null);
    try {
      if (action === 'publish') await publishPromotion(accessToken, branchId, promotion.id);
      else await cancelPromotion(accessToken, branchId, promotion.id);
      setConfirm(null);
      setExpandedId('');
      setNotice(action === 'publish'
        ? { title: 'Promoción publicada', text: 'El cambio se guardó en el servidor.' }
        : { title: 'Promoción cancelada', text: 'Ya no aparece como vigente.' });
      list.reload();
    } catch (failure) {
      setNotice({
        tone: 'error',
        title: action === 'publish' ? 'No se pudo publicar' : 'No se pudo cancelar',
        text: describeError(failure).message,
      });
    } finally {
      setBusyId('');
    }
  }

  // El recuento lo entrega el servidor; nunca es un número de muestra.
  const count = list.total === 0 ? '' : `${list.total} ${list.total === 1 ? 'promoción' : 'promociones'}`;
  const emptyTitle = q ? 'Ninguna promoción coincide'
    : status === 'draft' ? 'Todavía no hay borradores'
      : status === 'published' ? 'No hay promociones publicadas'
        : status === 'cancelled' ? 'No hay promociones canceladas'
          : 'No hay promociones vigentes';
  const emptyText = q ? 'Prueba con otro producto o mensaje.'
    : status === '' ? 'Cuando publiques una, aparecerá aquí.'
      : 'Cambia el filtro para ver otras promociones.';

  const needs = form ? kindNeeds(form.kind) : [];

  return <PromotionsPage go={go} busy={saving || Boolean(busyId)}>
    <PromotionsSearch value={search} onChangeText={changeSearch} />
    <PromotionFilters selected={status} onSelect={changeFilter} />

    {notice ? <PromotionNotice title={notice.title} tone={notice.tone}>{notice.text}</PromotionNotice> : null}

    <PromotionsSection title="Promociones" count={count}>
      {!branchId
        ? <View style={P.pad}><PromotionNotice title="Elige una tienda">Las promociones pertenecen a una sucursal. Elige una arriba.</PromotionNotice></View>
        : list.loading
          ? <View style={P.pad}><PromotionNotice title="Cargando promociones">Estamos consultando las promociones de tu tienda.</PromotionNotice></View>
          : list.error
            ? <View style={{ padding: 16, gap: 12 }}>
              <PromotionNotice title="No pudimos cargar las promociones" tone="error">
                Revisa tu conexión y vuelve a intentarlo.
              </PromotionNotice>
              <PromotionsAction secondary onPress={list.reload}>Reintentar</PromotionsAction>
            </View>
            : list.items.length === 0
              ? <View style={P.pad}><PromotionNotice title={emptyTitle}>{emptyText}</PromotionNotice></View>
              : list.items.map((promotion, index) => {
                const expanded = expandedId === promotion.id;
                const pending = confirm?.id === promotion.id ? confirm.action : '';
                return <PromotionRow key={promotion.id} promotion={promotion} separated={index > 0}
                  expanded={expanded}
                  onToggle={() => {
                    if (busyId) return;
                    setExpandedId(expanded ? '' : promotion.id);
                    setConfirm(null);
                  }}>
                  {promotion.message ? <Text style={P.message}>{promotion.message}</Text> : null}
                  <View style={P.facts}>
                    <Text style={P.fact}>{formatRange(promotion)}</Text>
                    {describeConditions(promotion).map(detail => <Text key={detail} style={P.fact}>{detail}</Text>)}
                    {promotion.created_by_name ? <Text style={P.fact}>Creada por: {promotion.created_by_name}</Text> : null}
                  </View>

                  {promotion.status === 'cancelled'
                    ? <Text style={P.hint}>Esta promoción fue cancelada y ya no se envía.</Text>
                    : !manage
                      ? <Text style={P.hint}>Solo lectura. Tu cuenta no administra promociones.</Text>
                      : pending
                        ? <View style={P.confirm}>
                          <Text style={P.confirmTitle}>
                            {pending === 'publish' ? '¿Publicar esta promoción?' : '¿Cancelar esta promoción?'}
                          </Text>
                          <Text style={P.confirmText}>
                            {pending === 'publish'
                              ? 'Quedará publicada y no podrá volver a borrador.'
                              : 'Dejará de mostrarse como vigente. El registro no se borra.'}
                          </Text>
                          <View style={P.confirmActions}>
                            <PromotionsAction danger={pending === 'cancel'} loading={busyId === promotion.id}
                              loadingLabel={pending === 'publish' ? 'Publicando…' : 'Cancelando…'}
                              onPress={() => act(promotion, pending)}>
                              {pending === 'publish' ? 'Sí, publicar' : 'Sí, cancelar'}
                            </PromotionsAction>
                            <PromotionsAction secondary disabled={busyId === promotion.id}
                              onPress={() => setConfirm(null)}>Ahora no</PromotionsAction>
                          </View>
                        </View>
                        : <View style={P.actions}>
                          {promotion.status === 'draft'
                            ? <PromotionsAction onPress={() => setConfirm({ id: promotion.id, action: 'publish' })}>
                              Publicar
                            </PromotionsAction>
                            : null}
                          <PromotionsAction secondary onPress={() => openEdit(promotion)}>Editar</PromotionsAction>
                          <PromotionsAction secondary onPress={() => setConfirm({ id: promotion.id, action: 'cancel' })}>
                            Cancelar
                          </PromotionsAction>
                        </View>}
                </PromotionRow>;
              })}
    </PromotionsSection>

    {list.items.length > 0 ? <PromotionsPager page={page} totalPages={list.totalPages}
      onPrevious={() => setPage(value => Math.max(1, value - 1))}
      onNext={() => setPage(value => Math.min(list.totalPages, value + 1))} /> : null}

    <PromotionsAction secondary onPress={list.reload} disabled={list.loading}>Actualizar</PromotionsAction>

    {manage ? <PromotionsAction onPress={openCreate} disabled={!branchId || saving}>
      Nueva promoción
    </PromotionsAction> : null}

    <PromotionSheet visible={Boolean(form)} title={form?.mode === 'edit' ? 'Editar promoción' : 'Nueva promoción'}
      onClose={closeForm} busy={saving}>
      {form ? <>
        {formError ? <PromotionNotice title="No se pudo guardar" tone="error">{formError}</PromotionNotice> : null}

        <Text style={P.fieldLabel}>Producto</Text>
        <PromotionProductPicker disabled={saving} search={productSearch} onChangeSearch={setProductSearch}
          products={productCatalog.items} loading={productCatalog.loading} error={productCatalog.error}
          selected={form.productId ? { id: form.productId, name: form.productName || 'Producto elegido', sku: form.productSku } : null}
          onSelect={product => updateForm(product
            ? { productId: product.id, productName: product.name, productSku: product.sku || '' }
            : { productId: '', productName: '', productSku: '' })} />
        {formErrors.product ? <Text style={P.fieldError}>{formErrors.product}</Text> : null}

        <Text style={P.fieldLabel}>Tipo de promoción</Text>
        <KindChips selected={form.kind} onSelect={kind => updateForm({ kind })} />

        <View style={P.dateRow}>
          <View style={P.dateField}>
            <PromotionField label="Inicio (fecha)" value={form.startDate} editable={!saving}
              onChangeText={startDate => updateForm({ startDate })}
              placeholder="AAAA-MM-DD" autoCapitalize="none" error={formErrors.starts} />
          </View>
          <View style={P.dateField}>
            <PromotionField label="Inicio (hora)" value={form.startTime} editable={!saving}
              onChangeText={startTime => updateForm({ startTime })}
              placeholder="HH:MM" autoCapitalize="none" />
          </View>
        </View>
        <View style={P.dateRow}>
          <View style={P.dateField}>
            <PromotionField label="Fin (fecha)" value={form.endDate} editable={!saving}
              onChangeText={endDate => updateForm({ endDate })}
              placeholder="AAAA-MM-DD" autoCapitalize="none" error={formErrors.ends} />
          </View>
          <View style={P.dateField}>
            <PromotionField label="Fin (hora)" value={form.endTime} editable={!saving}
              onChangeText={endTime => updateForm({ endTime })}
              placeholder="HH:MM" autoCapitalize="none" />
          </View>
        </View>
        <Text style={P.hint}>Se usa la hora de tu teléfono. El fin debe ser posterior al inicio.</Text>

        {needs.includes('promotion_price') ? <PromotionField label="Precio promocional"
          value={form.promotionPrice} editable={!saving} keyboardType="decimal-pad"
          onChangeText={promotionPrice => updateForm({ promotionPrice })}
          placeholder="Ej. 18.50" error={formErrors.promotionPrice}
          hint={form.kind === 'del_dia' ? 'Opcional para una promoción del día.' : 'Debe ser menor al precio de venta.'} /> : null}

        {needs.includes('min_quantity') ? <PromotionField label="Cantidad mínima"
          value={form.minQuantity} editable={!saving} keyboardType="number-pad"
          onChangeText={minQuantity => updateForm({ minQuantity })}
          placeholder="Ej. 3" error={formErrors.minQuantity} /> : null}

        {needs.includes('related_product_id') ? <>
          <Text style={P.fieldLabel}>Producto complementario</Text>
          <PromotionProductPicker disabled={saving} search={relatedSearch} onChangeSearch={setRelatedSearch}
            products={relatedCatalog.items} loading={relatedCatalog.loading} error={relatedCatalog.error}
            selected={form.relatedProductId
              ? { id: form.relatedProductId, name: form.relatedProductName || 'Producto complementario elegido' }
              : null}
            onSelect={product => updateForm(product
              ? { relatedProductId: product.id, relatedProductName: product.name }
              : { relatedProductId: '', relatedProductName: '' })} />
          {formErrors.relatedProduct ? <Text style={P.fieldError}>{formErrors.relatedProduct}</Text> : null}
        </> : null}

        <PromotionField label="Mensaje para el cliente" value={form.message} editable={!saving}
          onChangeText={message => updateForm({ message })} multiline maxLength={280}
          placeholder="Explica la promoción en una frase corta."
          hint={`${form.message.length}/280`} error={formErrors.message} />

        <PromotionsAction loading={saving} loadingLabel="Guardando…" onPress={save}>
          {form.mode === 'edit' ? 'Guardar cambios' : 'Guardar borrador'}
        </PromotionsAction>
        <PromotionsAction secondary disabled={saving} onPress={closeForm}>Cancelar</PromotionsAction>
      </> : null}
    </PromotionSheet>

    <PromotionNotice title="Sobre las promociones">
      Solo el propietario, gerencia o el administrador pueden crearlas. Una promoción publicada ya no vuelve a borrador; si te equivocas, cancélala y crea otra.
    </PromotionNotice>
  </PromotionsPage>;
}
