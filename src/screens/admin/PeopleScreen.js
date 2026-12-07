import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { FeedbackDialog } from '../../components/FeedbackDialog';
import { AccountIcon } from '../../components/account';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { peopleService } from '../../services/peopleService';
import { getPendingUsers } from '../../services/authService';
import { deviceAdapter } from '../../services/deviceAdapter';
import { useAsyncAction } from '../../utils/useAsyncAction';
import { describeError } from '../../utils/errorMessages';
import { canApprove, isEmail } from '../../utils/validation';
import { useSafeInsets } from '../../components/safeArea';
import { peopleStyles as P } from '../../theme/people';
import {
  PeopleAction, PeopleChoices, PeopleDetailRow, PeopleField, PeopleNotice,
  PeoplePage, PeopleRow, PeopleTabs, ProductSection, ProductToggleRow, PeopleSearch, PeoplePager,
} from './PeopleUI';

const PRODUCT_PAGE_SIZE = 5;

const SECTIONS = [
  ['employees', 'Empleados'],
  ['customers', 'Clientes'],
  ['suppliers', 'Proveedores'],
];

const EMPTY_FORM = {
  firstName: '', lastName: '', email: '', phoneNumber: '', password: '',
  role: 'employee', name: '', contactEmail: '', whatsappNumber: '',
};

// Roles asignables desde el alta de personal. `owner` y `sudo` se excluyen:
// owner inicia la plataforma y sudo es el administrador único. `staff` era un
// alias de `employee`: ya no se ofrece, pero los registros antiguos se listan.
// El valor es el que espera el backend; la etiqueta es para quien usa la app.
const ROLE_OPTIONS = [
  ['manager', 'Gerente'],
  ['rh', 'RRHH'],
  ['gerencia', 'Gerencia'],
  ['employee', 'Empleado'],
];

const fullName = (item) => `${item.firstName || ''} ${item.lastName || ''}`.trim() || item.email;
const isPending = (item) => item?.accountStatus === 'pending' || item?.account_status === 'pending';
// Gerente y gerencia crean, pero no aprueban: su alta queda pendiente.
const createsPending = (user) => ['manager', 'gerencia'].includes(user?.role?.toLowerCase());
const dateLabel = (value) => {
  if (!value) return '—';
  try { return new Date(value).toLocaleString(); } catch { return String(value); }
};
const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function PeopleScreen({ go }) {
  const insets = useSafeInsets();
  const { user, accessToken } = useAuth();
  const d = useDevices();
  const branchId = d.branchId;
  const [section, setSection] = useState('employees');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [reload, setReload] = useState(0);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState(null);
  const [modal, setModal] = useState(null); // 'form' | 'purchases' | 'products'
  const [confirming, setConfirming] = useState(false);
  const [formError, setFormError] = useState('');
  const [favorites, setFavorites] = useState({ items: [], page: 1, totalPages: 1, loading: false, error: false });
  const favoritesReq = useRef(0);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [links, setLinks] = useState([]);
  const [productQuery, setProductQuery] = useState('');
  const [productPage, setProductPage] = useState(1);
  const [feedback, setFeedback] = useState(null);
  const [seller, setSeller] = useState(null); // permiso de vender del empleado editado
  const [pendingCount, setPendingCount] = useState({ loading: true, error: false, value: 0 });
  const pendingReq = useRef(0);
  const task = useAsyncAction();

  const load = useCallback(async () => {
    if (!branchId) {
      setError('Elige una sucursal desde la pestaña Tienda.');
      return;
    }
    setLoading(true); setError('');
    try {
      let result;
      if (section === 'employees') {
        result = await peopleService.listEmployees({ branchId, accessToken, includeInactive });
      } else if (section === 'customers') {
        result = await peopleService.listCustomers({ branchId, accessToken, includeInactive });
      } else {
        result = await peopleService.listSuppliers({ branchId, accessToken, includeInactive });
      }
      setItems(Array.isArray(result?.items) ? result.items : []);
    } catch (failure) {
      setError(failure.message || 'No pudimos cargar la lista.');
    } finally { setLoading(false); }
  }, [branchId, accessToken, section, includeInactive]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load, reload]);

  useEffect(() => {
    if (section !== 'employees' || !canApprove(user)) return undefined;
    const request = ++pendingReq.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPendingCount({ loading: true, error: false, value: 0 });
    getPendingUsers(accessToken)
      .then((data) => {
        if (request === pendingReq.current) {
          setPendingCount({ loading: false, error: false, value: Array.isArray(data) ? data.length : 0 });
        }
      })
      .catch(() => {
        if (request === pendingReq.current) setPendingCount({ loading: false, error: true, value: 0 });
      });
    return () => { pendingReq.current += 1; };
  }, [section, accessToken, user, reload]);

  const change = (key) => (value) => setForm((previous) => ({ ...previous, [key]: value }));
  const refresh = () => setReload((value) => value + 1);
  const close = () => {
    favoritesReq.current += 1;
    setModal(null); setEditing(null); setForm(EMPTY_FORM);
    setConfirming(false); setFormError(''); setProductQuery(''); setProductPage(1); task.setError(''); setSeller(null);
    setFavorites({ items: [], page: 1, totalPages: 1, loading: false, error: false });
    setPasswordOpen(false); setNewPassword(''); setConfirmPassword(''); setPasswordError('');
  };

  async function loadSeller(item) {
    setSeller(null);
    if (!item?.id || section !== 'employees' || !item.active || !canApprove(user)) return;
    try {
      const rows = await peopleService.listSellers({ branchId, accessToken });
      const found = rows.find((row) => row.userId === item.id) || null;
      setSeller({
        userId: item.id,
        canSell: Boolean(found?.canSell),
        grantedBy: found?.grantedBy || null,
        grantedAt: found?.grantedAt || null,
      });
    } catch {
      setSeller({ userId: item.id, canSell: false, grantedBy: null, grantedAt: null });
    }
  }

  async function loadCustomerFavorites(userId, page = 1) {
    const request = ++favoritesReq.current;
    setFavorites({ items: [], page, totalPages: 1, loading: true, error: false });
    try {
      const data = await peopleService.customerFavorites({ branchId, accessToken, userId, page, pageSize: 5 });
      if (request !== favoritesReq.current) return;
      setFavorites({
        items: Array.isArray(data?.items) ? data.items : [],
        page,
        totalPages: Math.max(1, Number(data?.total_pages) || 1),
        loading: false,
        error: false,
      });
    } catch {
      if (request !== favoritesReq.current) return;
      setFavorites({ items: [], page, totalPages: 1, loading: false, error: true });
    }
  }

  async function openForm(item = null) {
    favoritesReq.current += 1;
    setFavorites({ items: [], page: 1, totalPages: 1, loading: false, error: false });
    setPasswordOpen(false); setNewPassword(''); setConfirmPassword(''); setPasswordError('');
    setEditing(item);
    setConfirming(false); setFormError(''); task.setError('');
    if (section === 'suppliers') {
      setForm({ ...EMPTY_FORM, name: item?.name || '', contactEmail: item?.contactEmail || '',
        whatsappNumber: item?.whatsappNumber || '' });
    } else {
      setForm({ ...EMPTY_FORM, firstName: item?.firstName || '', lastName: item?.lastName || '',
        email: item?.email || '', phoneNumber: item?.phoneNumber || '',
        role: item?.role || 'employee' });
    }
    setModal('form');
    if (section === 'customers' && item?.id) await loadCustomerFavorites(item.id);
    await loadSeller(item);
  }

  async function save() {
    // Empleados y clientes se consultan: sus datos los edita cada persona.
    if (editing && section !== 'suppliers') return;
    if (section === 'suppliers') {
      if (!form.name.trim()) return setFormError('Escribe el nombre del proveedor.');
    } else {
      if (!form.firstName.trim() || !form.lastName.trim()) return setFormError('Escribe nombre y apellido.');
      if (!isEmail(form.email)) return setFormError('Escribe un correo válido.');
      if (!editing && form.password.length < 8) return setFormError('La contraseña debe tener al menos 8 caracteres.');
    }
    setFormError('');
    const common = { branchId, accessToken, data: {} };
    if (section === 'suppliers') {
      common.data = { name: form.name.trim(), contact_email: form.contactEmail.trim() || null,
        whatsapp_number: form.whatsappNumber.trim() || null };
    } else {
      common.data = { first_name: form.firstName.trim(), last_name: form.lastName.trim(),
        email: form.email.trim().toLowerCase(), phone_number: form.phoneNumber.trim() || null };
      if (!editing && section === 'employees') common.data.role = form.role;
      if (!editing) common.data.password = form.password;
    }
    const saved = await task.run(() => {
      if (section === 'employees') {
        return editing
          ? peopleService.updateEmployee({ ...common, userId: editing.id })
          : peopleService.createEmployee(common);
      }
      if (section === 'customers') {
        return editing
          ? peopleService.updateCustomer({ ...common, userId: editing.id })
          : peopleService.createCustomer(common);
      }
      return editing
        ? peopleService.updateSupplier({ ...common, supplierId: editing.id })
        : peopleService.createSupplier(common);
    });
    if (!saved) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Entendido', onClose: () => setFeedback(null) });
    }
    const label = section === 'suppliers' ? saved.name : fullName(saved);
    const pending = !editing && section === 'employees' && createsPending(user);
    close(); refresh();
    if (pending) {
      return setFeedback({
        variant: 'warning', title: 'Cuenta en revisión',
        message: `"${label}" quedó registrada. Falta la aprobación de owner, sudo o RRHH.`,
        hint: 'La persona no podrá iniciar sesión hasta que aprueben o rechacen su cuenta.',
        actionLabel: 'Entendido', onClose: () => setFeedback(null),
      });
    }
    setFeedback({ variant: 'success', title: editing ? 'Cambios guardados' : 'Registro creado',
      message: `${label} quedó guardado.`, actionLabel: 'Entendido', onClose: () => setFeedback(null) });
  }

  async function deactivate() {
    if (!editing || !confirming) return;
    const result = await task.run(() => {
      if (section === 'employees') return peopleService.deactivateEmployee({ branchId, accessToken, userId: editing.id });
      if (section === 'customers') return peopleService.deactivateCustomer({ branchId, accessToken, userId: editing.id });
      return peopleService.deactivateSupplier({ branchId, accessToken, supplierId: editing.id });
    });
    if (!result) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Entendido', onClose: () => setFeedback(null) });
    }
    close(); refresh();
    setFeedback({ variant: 'success', title: 'Registro dado de baja',
      message: 'El registro se conserva en el historial y ya no aparece en la lista activa.',
      actionLabel: 'Entendido', onClose: () => setFeedback(null) });
  }

  async function setSellerPermission(allow) {
    if (!editing?.id || !branchId) return;
    const result = await task.run(() => allow
      ? peopleService.grantSeller({ branchId, accessToken, userId: editing.id })
      : peopleService.revokeSeller({ branchId, accessToken, userId: editing.id }));
    if (!result) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Entendido', onClose: () => setFeedback(null) });
    }
    setSeller({
      userId: editing.id, canSell: allow,
      grantedBy: allow ? user?.id : null,
      grantedAt: allow ? new Date().toISOString() : null,
    });
    setFeedback({
      variant: 'success',
      title: allow ? 'Permiso otorgado' : 'Permiso retirado',
      message: allow
        ? `${fullName(editing)} ya puede vender en el POS.`
        : `${fullName(editing)} ya no podrá vender en el POS.`,
      actionLabel: 'Entendido', onClose: () => setFeedback(null),
    });
  }

  async function resetPassword() {
    if (!editing?.id || !canApprove(user)) return;
    if (newPassword.length < 8) return setPasswordError('La contraseña debe tener al menos 8 caracteres.');
    if (newPassword !== confirmPassword) return setPasswordError('Las contraseñas no coinciden.');
    setPasswordError('');
    const result = await task.run(() => peopleService.resetEmployeePassword({
      branchId, accessToken, userId: editing.id, newPassword,
    }));
    if (!result) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Entendido', onClose: () => setFeedback(null) });
    }
    setPasswordOpen(false); setNewPassword(''); setConfirmPassword('');
    setFeedback({
      variant: 'success', title: 'Contraseña actualizada',
      message: `${fullName(editing)} deberá iniciar sesión de nuevo.`,
      actionLabel: 'Entendido', onClose: () => setFeedback(null),
    });
  }

  async function openProducts(item) {
    setEditing(item); setModal('products'); setLinks([]); setProductQuery(''); setProductPage(1); setError('');
    const result = await task.run(async () => {
      const [current, catalog] = await Promise.all([
        peopleService.supplierProducts({ branchId, accessToken, supplierId: item.id }),
        deviceAdapter.listProducts({ branchId, accessToken }),
      ]);
      return { current, catalog };
    });
    if (!result) return;
    const linked = new Map((result.current.items || []).map((row) => [row.productId, row]));
    setLinks((result.catalog || []).map((product) => ({
      productId: product.id, name: product.name, sku: product.sku,
      supplierSku: linked.get(product.id)?.supplierSku || null,
      unitCost: linked.get(product.id)?.unitCost ?? null,
      isPreferred: Boolean(linked.get(product.id)?.isPreferred),
      associated: linked.has(product.id),
    })));
  }

  function toggleLink(productId) {
    setLinks((previous) => previous.map((row) => row.productId === productId
      ? { ...row, associated: !row.associated } : row));
  }

  async function saveProducts() {
    const products = links.filter((row) => row.associated).map((row) => ({
      product_id: row.productId, supplier_sku: row.supplierSku || null,
      unit_cost: row.unitCost, is_preferred: row.isPreferred,
    }));
    const result = await task.run(() => peopleService.replaceSupplierProducts({
      branchId, accessToken, supplierId: editing.id, products,
    }));
    if (!result) {
      const info = describeError(task.getFailure());
      task.setError('');
      return setFeedback({ variant: 'error', ...info, actionLabel: 'Entendido', onClose: () => setFeedback(null) });
    }
    close();
    setFeedback({ variant: 'success', title: 'Productos actualizados',
      message: `${products.length} producto(s) asociados a ${editing.name}.`,
      actionLabel: 'Entendido', onClose: () => setFeedback(null) });
  }

  const query = normalize(productQuery);
  const matches = (row) => normalize(`${row.name || ''} ${row.sku || ''}`).includes(query);
  const associatedLinks = links.filter((row) => row.associated && matches(row));
  const otherLinks = links.filter((row) => !row.associated && matches(row));
  const visibleLinks = [...associatedLinks, ...otherLinks];
  const pageCount = Math.max(1, Math.ceil(visibleLinks.length / PRODUCT_PAGE_SIZE));
  const safePage = Math.min(productPage, pageCount);
  const pageLinks = visibleLinks.slice((safePage - 1) * PRODUCT_PAGE_SIZE, safePage * PRODUCT_PAGE_SIZE);
  const pageAssociated = pageLinks.filter((row) => row.associated);
  const pageOther = pageLinks.filter((row) => !row.associated);
  const readOnly = Boolean(editing && section !== 'suppliers');

  return <PeoplePage go={go} busy={task.loading}>
    <PeopleTabs options={SECTIONS} value={section}
      onChange={(key) => { setSection(key); setModal(null); setEditing(null); setProductQuery(''); }} />

    {section === 'employees' && canApprove(user) ? (
      <Pressable accessibilityRole="button" accessibilityLabel="Cuentas por aprobar"
        onPress={() => go('approve', { back: 'people' })}
        style={({ pressed }) => [P.approvalCard, pressed && P.pressed]}>
        <View style={P.approvalIcon}><AccountIcon name="people" /></View>
        <View style={P.rowBody}>
          <Text style={P.cardTitle}>Cuentas por aprobar</Text>
          <Text style={P.cardText}>
            {pendingCount.loading ? 'Consultando…' : pendingCount.error ? 'No pudimos consultar'
              : `${pendingCount.value} ${pendingCount.value === 1 ? 'cuenta esperando' : 'cuentas esperando'}`}
          </Text>
        </View>
        <Text style={P.chevron}>›</Text>
      </Pressable>
    ) : null}

    <PeopleNotice>
      {section === 'employees' && 'Aquí das de alta al personal y consultas sus datos. Cada empleado edita su información desde Mi cuenta.'}
      {section === 'customers' && 'Aquí consultas los datos y las compras de los clientes. Sus datos no se editan desde aquí.'}
      {section === 'suppliers' && 'Aquí administras a los proveedores y los productos que suministran.'}
    </PeopleNotice>

    <View style={P.footer}>
      <PeopleAction secondary onPress={() => openForm()}>
        {`+ Nuevo ${section === 'employees' ? 'empleado' : section === 'customers' ? 'cliente' : 'proveedor'}`}
      </PeopleAction>
      <PeopleAction secondary onPress={() => { setIncludeInactive((value) => !value); refresh(); }}>
        {includeInactive ? 'Ver solo activos' : 'Ver también dados de baja'}
      </PeopleAction>
    </View>

    {error || task.error ? <PeopleNotice tone="error" title="No pudimos cargar">{error || task.error}</PeopleNotice> : null}
    {loading ? <PeopleNotice>Cargando lista…</PeopleNotice> : null}
    {!loading && !error && items.length === 0 ? <PeopleNotice>No hay registros para mostrar.</PeopleNotice> : null}
    {!loading && items.length > 0 ? <View style={P.list}>{items.map((item) => <PeopleRow key={item.id}
      title={section === 'suppliers' ? item.name : fullName(item)}
      detail={section === 'suppliers'
        ? `${item.contactEmail || 'Sin correo'}`
        : `${item.email || 'Sin correo'}`}
      inactive={!item.active}
      badge={section === 'employees' && isPending(item) ? 'En revisión' : undefined}
      onPress={() => (section === 'suppliers' && item.active ? openProducts(item) : openForm(item))}
    />)}</View> : null}

    <Modal visible={modal === 'form'} transparent animationType="fade" onRequestClose={() => !task.loading && close()}>
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={insets.top} style={{ flex: 1 }}>
        <Pressable style={P.modalLayer} onPress={() => { if (!task.loading) close(); }} accessible={false}>
          <Pressable style={P.modal} onPress={(event) => event.stopPropagation()}
            accessible={false} accessibilityViewIsModal>
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="none"
              contentContainerStyle={P.modalScroll}>
          <Text style={P.modalTitle}>{editing
            ? (section === 'suppliers' ? 'Editar proveedor'
              : section === 'employees' ? 'Datos del empleado' : 'Datos del cliente')
            : 'Nuevo registro'}</Text>

          {readOnly ? (<>
            <PeopleDetailRow label="Nombre" value={editing.firstName} />
            <PeopleDetailRow label="Apellido" value={editing.lastName} />
            <PeopleDetailRow label="Correo" value={editing.email} />
            <PeopleDetailRow label="Teléfono" value={editing.phoneNumber} />
            {section === 'employees' ? <PeopleDetailRow label="Rol" value={editing.role} /> : null}
            {section === 'employees' && isPending(editing) ? <PeopleNotice tone="warning" title="Cuenta en revisión">
              Falta la aprobación de owner, sudo o RRHH. La persona todavía no puede iniciar sesión.
            </PeopleNotice> : null}
            <PeopleNotice>{section === 'employees'
              ? 'Los datos personales los edita cada empleado desde Mi cuenta.'
              : 'Los datos del cliente son solo lectura.'}</PeopleNotice>
            {section === 'employees' && editing.active && canApprove(user) ? <View style={P.saleBox}>
              <Text style={P.saleTitle}>Permiso para vender en el POS</Text>
              <Text style={P.saleText}>
                {seller?.canSell
                  ? 'Autorizado. Puede vender cuando desbloquee la caja con su contraseña.'
                  : 'Sin autorización. Podrá consultar, pero no vender.'}
              </Text>
              <PeopleAction secondary loading={task.loading}
                onPress={() => setSellerPermission(!seller?.canSell)}>
                {seller?.canSell ? 'Quitar permiso de vender' : 'Autorizar para vender'}
              </PeopleAction>
              {seller?.grantedAt ? <Text style={P.saleText}>Otorgado el {dateLabel(seller.grantedAt)}</Text> : null}
            </View> : null}
            {section === 'employees' && editing.active && !isPending(editing) && canApprove(user) ? <>
              <PeopleAction secondary onPress={() => setPasswordOpen((value) => !value)}>
                {passwordOpen ? 'Cerrar cambio de contraseña' : 'Cambiar contraseña'}
              </PeopleAction>
              {passwordOpen ? <View style={P.saleBox}>
                <Text style={P.saleTitle}>Nueva contraseña</Text>
                <Text style={P.saleText}>La persona deberá iniciar sesión de nuevo.</Text>
                <PeopleField label="Nueva contraseña" value={newPassword}
                  onChangeText={(value) => { setNewPassword(value); setPasswordError(''); }} password />
                <PeopleField label="Confirmar contraseña" value={confirmPassword}
                  onChangeText={(value) => { setConfirmPassword(value); setPasswordError(''); }} password />
                {passwordError ? <PeopleNotice tone="error">{passwordError}</PeopleNotice> : null}
                <PeopleAction loading={task.loading} onPress={resetPassword}>Guardar contraseña</PeopleAction>
                <PeopleAction secondary disabled={task.loading} onPress={() => {
                  setPasswordOpen(false); setNewPassword(''); setConfirmPassword(''); setPasswordError('');
                }}>Cancelar</PeopleAction>
              </View> : null}
            </> : null}
            {section === 'customers' ? <View style={P.card}>
              <Text style={P.cardTitle}>Productos favoritos</Text>
              {favorites.loading ? <PeopleNotice>Cargando favoritos…</PeopleNotice> : null}
              {favorites.error ? <>
                <PeopleNotice tone="error" title="No pudimos cargar los favoritos">
                  Puedes reintentar sin salir de esta ventana.
                </PeopleNotice>
                <PeopleAction secondary onPress={() => loadCustomerFavorites(editing.id, favorites.page)}>
                  Reintentar favoritos
                </PeopleAction>
              </> : null}
              {!favorites.loading && !favorites.error && favorites.items.length === 0 ? (
                <PeopleNotice>Este cliente aún no tiene productos favoritos.</PeopleNotice>
              ) : null}
              {!favorites.loading && !favorites.error ? favorites.items.map((product) => <View key={product.id} style={P.productRow}>
                <View style={P.productBody}>
                  <Text style={P.productName} numberOfLines={1}>{product.name}</Text>
                  {product.sku ? <Text style={P.productSku} numberOfLines={1}>SKU {product.sku}</Text> : null}
                </View>
              </View>) : null}
              {!favorites.error && favorites.totalPages > 1 ? <PeoplePager page={favorites.page}
                pageCount={favorites.totalPages} onChange={(page) => loadCustomerFavorites(editing.id, page)} /> : null}
            </View> : null}
          </>) : (<>
            {section === 'suppliers' ? <>
              <PeopleField label="Nombre del proveedor" value={form.name} onChangeText={change('name')} />
              <PeopleField label="Correo de contacto" value={form.contactEmail}
                onChangeText={change('contactEmail')} keyboardType="email-address" />
              <PeopleField label="WhatsApp" value={form.whatsappNumber}
                onChangeText={change('whatsappNumber')} keyboardType="phone-pad" />
            </> : <>
              <PeopleField label="Nombre" value={form.firstName} onChangeText={change('firstName')}
                error={formError && !form.firstName.trim() ? formError : undefined} />
              <PeopleField label="Apellido" value={form.lastName} onChangeText={change('lastName')}
                error={formError && !form.lastName.trim() ? formError : undefined} />
              <PeopleField label="Correo" value={form.email} onChangeText={change('email')}
                keyboardType="email-address"
                error={formError && form.firstName.trim() && form.lastName.trim() ? formError : undefined} />
              <PeopleField label="Teléfono" value={form.phoneNumber} onChangeText={change('phoneNumber')}
                keyboardType="phone-pad" />
              {section === 'employees' && !editing ? <>
                <Text style={P.cardText}>Elige el rol de la lista.</Text>
                <PeopleChoices options={ROLE_OPTIONS} value={form.role}
                  onChange={(value) => setForm((previous) => ({ ...previous, role: value }))} />
                {!editing && createsPending(user) ? <PeopleNotice>
                  Al guardar, la cuenta quedará pendiente de aprobación de owner o RRHH.
                </PeopleNotice> : null}
              </> : null}
              {!editing ? <PeopleField label="Contraseña inicial" value={form.password}
                onChangeText={change('password')} password /> : null}
            </>}
            {formError ? <PeopleNotice tone="error">{formError}</PeopleNotice> : null}
            <PeopleAction loading={task.loading} onPress={save}>Guardar</PeopleAction>
          </>)}

          {editing?.active ? (confirming ? <>
            <PeopleNotice tone="error" title={`¿Dar de baja a ${section === 'suppliers' ? editing.name : fullName(editing)}?`}>
              El historial se conserva.
            </PeopleNotice>
            <PeopleAction loading={task.loading} onPress={deactivate}>Sí, dar de baja</PeopleAction>
            <PeopleAction secondary onPress={() => setConfirming(false)}>Cancelar</PeopleAction>
          </> : <PeopleAction secondary onPress={() => setConfirming(true)}>Dar de baja</PeopleAction>) : null}
          {task.error ? <PeopleNotice tone="error">{task.error}</PeopleNotice> : null}
          <PeopleAction secondary disabled={task.loading} onPress={close}>Cerrar</PeopleAction>
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>

    <Modal visible={modal === 'products'} transparent animationType="fade" onRequestClose={() => !task.loading && close()}>
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={insets.top} style={{ flex: 1 }}>
        <Pressable style={P.modalLayer} onPress={() => { if (!task.loading) close(); }} accessible={false}>
          <Pressable style={P.modal} onPress={(event) => event.stopPropagation()}
            accessible={false} accessibilityViewIsModal>
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="none"
              contentContainerStyle={P.modalScroll}>
          <Text style={P.modalTitle}>Productos de {editing?.name || ''}</Text>
          <PeopleNotice>Toca un producto para asociarlo o quitarlo. Solo se guarda al pulsar «Guardar asociaciones».</PeopleNotice>
          {task.error ? <PeopleNotice tone="error">{task.error}</PeopleNotice> : null}
          {links.length === 0 ? <PeopleNotice>No hay productos en el catálogo de esta empresa.</PeopleNotice> : <>
            <PeopleSearch value={productQuery}
              onChangeText={(value) => { setProductQuery(value); setProductPage(1); }} />
            {visibleLinks.length === 0 ? (
              <PeopleNotice>Ningún producto coincide con la búsqueda.</PeopleNotice>
            ) : null}
            {pageAssociated.length ? <ProductSection title="Ya suministrados"
              count={`${associatedLinks.length} de ${links.length} asociados`}>
              {pageAssociated.map((row) => <ProductToggleRow key={row.productId} name={row.name} sku={row.sku}
                associated onPress={() => toggleLink(row.productId)} />)}
            </ProductSection> : null}
            {pageOther.length ? <ProductSection title="Más productos"
              count={`${otherLinks.length} disponibles`}>
              {pageOther.map((row) => <ProductToggleRow key={row.productId} name={row.name} sku={row.sku}
                associated={false} onPress={() => toggleLink(row.productId)} />)}
            </ProductSection> : null}
            {pageCount > 1 ? <PeoplePager page={safePage} pageCount={pageCount} onChange={setProductPage} /> : null}
          </>}
          <PeopleAction loading={task.loading} onPress={saveProducts}>Guardar asociaciones</PeopleAction>
          <PeopleAction secondary onPress={() => openForm(editing)}>Editar datos del proveedor</PeopleAction>
          <PeopleAction secondary disabled={task.loading} onPress={close}>Cerrar</PeopleAction>
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>

    <FeedbackDialog visible={Boolean(feedback)} variant={feedback?.variant} title={feedback?.title}
      message={feedback?.message} code={feedback?.code} hint={feedback?.hint}
      actionLabel={feedback?.actionLabel} onClose={feedback?.onClose} />
  </PeoplePage>;
}
