import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const screen = read('../src/screens/admin/TokenScreen.js');
const ui = read('../src/screens/admin/TokenUI.js');
const theme = read('../src/theme/tokens.js');
const service = read('../src/services/settingsService.js');

test('Claves de registro usa el marco del rediseño y conserva su ruta', () => {
  assert.match(screen, /<TokenPage go=\{go\}/);
  assert.match(ui, /appearance="soft"/);
  assert.match(ui, /go\('panel'\)/);
  assert.match(ui, /Claves de registro/);
  assert.equal(screen.includes("components/ui"), false);
});

test('el código existente se consulta al entrar y no se genera solo', () => {
  assert.match(service, /export const getCustomerOrgCode/);
  assert.match(service, /apiRequest\(customerCodePath\(organizationId\), \{ accessToken \}\)/);
  assert.match(screen, /getCustomerOrgCode\(orgId, accessToken\)/);
  assert.match(screen, /useEffect\(\(\) => \{/);
  assert.match(screen, /setOrgCode\(data\?\.customer_code \|\| null\)/);
  assert.match(screen, /\}, \[canCode, orgId, accessToken, orgAttempt\]\);/);
  // La emisión solo ocurre dentro de la acción, nunca al montar.
  const loadEffect = screen.slice(screen.indexOf('useEffect(() => {'),
    screen.indexOf('}, [canCode, orgId, accessToken, orgAttempt]);'));
  assert.equal(loadEffect.includes('issueCustomerOrgCode'), false);
});

test('generar otro código pide confirmación porque reemplaza el anterior', () => {
  assert.match(screen, /if \(orgCode && !orgConfirmed\) \{/);
  assert.match(screen, /setOrgConfirmed\(true\); setOrgNotice\(''\); setOrgActionError\(''\);/);
  assert.match(screen, /¿Generar un código nuevo\?/);
  assert.match(screen, /El código anterior dejará de servir para nuevas cuentas\. Los clientes ya registrados no se verán afectados\./);
  assert.match(screen, /Sí, generar código nuevo/);
  assert.match(screen, /<TokenAction secondary disabled=\{orgTask\.loading\} onPress=\{\(\) => setOrgConfirmed\(false\)\}>Cancelar<\/TokenAction>/);
  assert.match(screen, /orgCode \? 'Generar código nuevo' : 'Generar código'/);
});

test('un fallo al consultar no se disfraza de código vacío', () => {
  assert.match(screen, /setOrgError\(describeError\(failure\)\.message\)/);
  assert.match(screen, /No pudimos consultar el código/);
  assert.match(screen, /setOrgAttempt\(\(attempt\) => attempt \+ 1\)/);
  assert.match(screen, /Todavía no hay un código activo\./);
});

test('solo se muestra a quien puede administrar el código de clientes', () => {
  assert.match(screen, /const canCode = canManageCustomerOrgCode\(user\)/);
  assert.match(screen, /canCode \? <TokenCard title="Código para clientes"/);
});

test('las claves de personas y equipos conservan emisión, validación y confirmación', () => {
  assert.match(screen, /issueBranchToken\(id\.trim\(\), accessToken\)/);
  assert.match(screen, /issueBusinessToken\(id\.trim\(\), accessToken\)/);
  assert.match(screen, /if \(!isUuid\(id\)\) return task\.setError\('Escribe un identificador válido\.'\)/);
  assert.match(screen, /Confirmar emisión y reemplazo/);
  assert.match(screen, /<TokenSheet visible=\{Boolean\(issued\)\}/);
  assert.equal(/Raspberry/i.test(screen), false, 'no se nombran equipos técnicos en la pantalla');
  assert.match(screen, /equipos de esta tienda/);
  assert.match(ui, /Selecciona y copia esta clave/);
  assert.match(ui, /Ya la guardé/);
});

test('los paneles limitan su altura y el contenido largo se desplaza dentro', () => {
  assert.match(theme, /modal: \{ maxHeight: '88%', backgroundColor: T\.surface, borderRadius: 24, overflow: 'hidden' \}/);
  assert.match(theme, /modalScroll: \{ padding: 20, gap: 12 \}/);
  assert.match(ui, /event\.stopPropagation\(\)/);
});
