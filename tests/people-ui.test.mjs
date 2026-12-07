import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const screen = read('../src/screens/admin/PeopleScreen.js');
const ui = read('../src/screens/admin/PeopleUI.js');
const theme = read('../src/theme/people.js');

test('Personas usa el marco del rediseño y mantiene su ruta', () => {
  assert.match(screen, /<PeoplePage go=\{go\}/);
  assert.match(ui, /appearance="soft"/);
  assert.match(ui, /go\('panel'\)/);
  assert.match(screen, /<PeopleTabs options=\{SECTIONS\}/);
  assert.match(screen, /<PeopleRow/);
});

test('los paneles limitan su altura en el contenedor y permiten desplazarse', () => {
  assert.equal((screen.match(/<Pressable style=\{P\.modal\}/g) || []).length, 2);
  assert.equal((screen.match(/contentContainerStyle=\{P\.modalScroll\}/g) || []).length, 2);
  assert.match(screen, /event\.stopPropagation\(\)/);
  assert.match(screen, /if \(!task\.loading\) close\(\)/);
  assert.match(theme, /modal: \{\s*maxHeight: '88%'/);
  assert.match(theme, /modalScroll: \{ padding: 20, gap: 12 \}/);
});

test('empleados y clientes se consultan, no se editan desde Personas', () => {
  assert.match(screen, /if \(editing && section !== 'suppliers'\) return;/);
  assert.match(screen, /'Datos del empleado'/);
  assert.match(screen, /'Datos del cliente'/);
  assert.match(screen, /Los datos personales los edita cada empleado desde Mi cuenta\./);
  assert.match(screen, /Los datos del cliente son solo lectura\./);
  assert.equal(screen.includes('Editar datos del cliente'), false);
  assert.equal(screen.includes('peopleService.updateCustomer'), true, 'el servicio se conserva aunque ya no se llame al editar');
});

test('los proveedores sí conservan su edición y el permiso de vender', () => {
  assert.match(screen, /'Editar proveedor'/);
  assert.match(screen, /peopleService\.updateSupplier/);
  assert.match(screen, /PeopleDetailRow label="Correo"/);
  assert.match(screen, /canApprove\(user\)/);
  assert.match(screen, /Permiso para vender en el POS/);
  assert.match(screen, /setSellerPermission/);
});

test('asociar productos se simplifica con búsqueda y dos secciones', () => {
  assert.match(screen, /<PeopleSearch value=\{productQuery\}/);
  assert.match(screen, /title="Ya suministrados"/);
  assert.match(screen, /title="Más productos"/);
  assert.match(screen, /const associatedLinks = links\.filter/);
  assert.match(screen, /const otherLinks = links\.filter/);
  assert.match(screen, /normalize\(`\$\{row\.name \|\| ''\} \$\{row\.sku \|\| ''\}`\)/);
  assert.match(screen, /toggleLink\(row\.productId\)/);
  assert.match(screen, /Ningún producto coincide con la búsqueda\./);
  assert.match(screen, /Guardar asociaciones/);
  assert.match(screen, /peopleService\.replaceSupplierProducts/);
  assert.match(screen, /deviceAdapter\.listProducts/);
});

test('la asociación muestra cinco productos por página y reinicia al buscar', () => {
  assert.match(screen, /PRODUCT_PAGE_SIZE = 5/);
  assert.match(screen, /const visibleLinks = \[\.\.\.associatedLinks, \.\.\.otherLinks\]/);
  assert.match(screen, /const pageCount = Math\.max\(1, Math\.ceil\(visibleLinks\.length \/ PRODUCT_PAGE_SIZE\)\)/);
  assert.match(screen, /const pageLinks = visibleLinks\.slice/);
  assert.match(screen, /<PeoplePager page=\{safePage\} pageCount=\{pageCount\} onChange=\{setProductPage\} \/>/);
  assert.match(screen, /setProductQuery\(value\); setProductPage\(1\)/);
  assert.match(ui, /Página \{page\} de \{pageCount\}/);
  assert.match(ui, /Página anterior/);
  assert.match(ui, /Página siguiente/);
});

test('solo owner, sudo y RRHH pueden cambiar la contraseña de un empleado', () => {
  assert.match(screen, /canApprove\(user\)/);
  assert.match(screen, /Cambiar contraseña/);
  assert.match(screen, /peopleService\.resetEmployeePassword/);
  assert.match(screen, /La contraseña debe tener al menos 8 caracteres\./);
  assert.match(screen, /Las contraseñas no coinciden\./);
  assert.match(screen, /deberá iniciar sesión de nuevo/);
});

test('del cliente solo se ven sus datos y favoritos, nunca compras', () => {
  assert.match(screen, /Productos favoritos/);
  assert.match(screen, /peopleService\.customerFavorites/);
  assert.match(screen, /Este cliente aún no tiene productos favoritos\./);
  assert.match(screen, /Reintentar favoritos/);
  assert.match(screen, /PeopleDetailRow label="Teléfono"/);
  assert.equal(screen.includes('Ver compras'), false);
  assert.equal(screen.includes('Compras de'), false);
  assert.equal(screen.includes('customerPurchases'), false);
});

test('alta y baja siguen disponibles y no se inventa una contraseña olvidada', () => {
  assert.match(screen, /Contraseña inicial/);
  assert.match(screen, /Dar de baja/);
  assert.match(screen, /Sí, dar de baja/);
  assert.equal(screen.includes('Restablecer contraseña'), false);
  assert.equal(screen.includes('Olvidé mi contraseña'), false);
});
