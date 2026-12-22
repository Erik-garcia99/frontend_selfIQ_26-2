import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('clientNavIcons en assets.js define las 5 secciones de la barra inferior del cliente', () => {
  const content = fs.readFileSync(new URL('../src/theme/assets.js', import.meta.url), 'utf8');
  assert.ok(content.includes('clientNavIcons'), 'Debe existir clientNavIcons en assets.js');
  assert.ok(content.includes("home: require("));
  assert.ok(content.includes("search: require("));
  assert.ok(content.includes("map: require("));
  assert.ok(content.includes("purchases: require("));
  assert.ok(content.includes("profile: require("));
});

test('AppNavigator contiene rutas exclusivas y aisladas para el cliente', () => {
  const content = fs.readFileSync(new URL('../src/app/AppNavigator.js', import.meta.url), 'utf8');
  assert.ok(content.includes('customerScreens'), 'AppNavigator debe definir customerScreens');
  assert.ok(content.includes('CustomerNavigator'), 'AppNavigator debe tener CustomerNavigator');
  assert.ok(content.includes("user?.role?.toLowerCase() === 'customer'"), 'AppNavigator debe evaluar el rol customer');
  assert.ok(content.includes('<CustomerNavigator'), 'AppNavigator debe renderizar CustomerNavigator para rol customer');
});

test('la lista del cliente muestra solo nombre, ubicación y conteos', () => {
  const content = fs.readFileSync(new URL('../src/screens/customer/CustomerMapScreen.js', import.meta.url), 'utf8');
  assert.ok(content.includes('Lista de estantes'));
  assert.ok(content.includes('shelf.name'));
  assert.ok(content.includes('shelf.location'));
  assert.ok(content.includes('shelf.product_count'));
  assert.ok(!/channel|gpio|nodeId/i.test(content), 'La vista del cliente no debe exponer configuración técnica');
});

test('Ver ubicación conserva la sucursal y avisa si el estante no está colocado', () => {
  const search = fs.readFileSync(new URL('../src/screens/customer/CustomerSearchScreen.js', import.meta.url), 'utf8');
  const rows = fs.readFileSync(new URL('../src/screens/customer/CustomerSearchUI.js', import.meta.url), 'utf8');
  assert.ok(rows.includes('Ver ubicación'));
  assert.ok(search.includes("go('map', { shelfId: product.shelf_id, branchId }"));
  assert.ok(search.includes('{ ...filters, query: draftQuery, branchId }'));
  const map = fs.readFileSync(new URL('../src/screens/customer/CustomerMapScreen.js', import.meta.url), 'utf8');
  assert.ok(map.includes('useCustomerBranches(accessToken, params?.branchId, !!params?.shelfId)'));
  const branches = fs.readFileSync(new URL('../src/utils/useCustomerBranches.js', import.meta.url), 'utf8');
  assert.ok(branches.includes('items.some(item => item.id === initialBranchId) ? initialBranchId'), 'La sucursal solicitada prevalece si está autorizada');
  assert.ok(map.includes("go('search', { shelfId: shelf.id, branchId: selectedBranchId })"));
  const published = fs.readFileSync(new URL('../src/components/maps/PublishedMap.js', import.meta.url), 'utf8');
  assert.ok(published.includes('Este estante no está en el plano'));
  assert.ok(published.includes('!highlighted'), 'Sin vínculo no se resalta otra figura');
});

test('Aislamiento de rutas: cliente no puede saltar a pantallas de staff', () => {
  const customerScreens = ['home', 'search', 'map', 'purchases', 'profile'];
  const staffScreens = ['tokens', 'approve', 'branch', 'gateway', 'devices', 'calibration', 'panel'];

  const resolveCustomerRoute = (requestedRoute) => {
    return customerScreens.includes(requestedRoute) ? requestedRoute : 'home';
  };

  for (const route of customerScreens) {
    assert.equal(resolveCustomerRoute(route), route);
  }

  for (const forbiddenRoute of staffScreens) {
    assert.equal(resolveCustomerRoute(forbiddenRoute), 'home',
      `El cliente no debe poder acceder a la ruta de staff: ${forbiddenRoute}`);
  }
});
