import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as React from 'react';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const tick = () => new Promise(resolve => setImmediate(resolve));

// Ejecuta el provider real sin módulos nativos, igual que los harness de pantallas.
function harness(refreshSession) {
  const values = [], effects = [], pending = [];
  let cursor = 0, unauthorized;
  const hooks = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = initial;
      return [values[index], next => {
        values[index] = typeof next === 'function' ? next(values[index]) : next;
      }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = { current: initial };
      return values[index];
    },
    useCallback(callback) { return callback; },
    useEffect(callback, deps) {
      const index = cursor++;
      const previous = effects[index];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
        pending.push(() => {
          previous?.cleanup?.();
          effects[index] = { deps, cleanup: callback() };
        });
      }
    },
  };
  const filename = fileURLToPath(new URL('../src/context/AuthContext.js', import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === 'react') return hooks;
    if (id === 'expo-secure-store') return {
      getItemAsync: async () => null,
      setItemAsync: async () => {},
      deleteItemAsync: async () => {},
    };
    if (id === '../services/authService') return {
      login: async () => ({ access_token: 'access-0', refresh_token: 'refresh-0', user: { id: 'u' } }),
      logout: async () => {},
      refreshSession,
      getCurrentUser: async () => ({ id: 'u' }),
    };
    if (id === '../services/http') return {
      setUnauthorizedHandler: handler => { unauthorized = handler; },
    };
    return require(id);
  };
  const { code } = transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [
      [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
    ],
  });
  mod._compile(code, filename);
  return {
    render() {
      cursor = 0;
      const tree = mod.exports.AuthProvider({ children: null });
      while (pending.length) pending.shift()();
      return tree.props.value;
    },
    unauthorized: token => unauthorized(token),
    unmount() { effects.forEach(effect => effect?.cleanup?.()); },
  };
}

async function signedIn(refreshSession) {
  const app = harness(refreshSession);
  app.render();
  await tick();
  await app.render().signIn('user@example.test', 'password');
  app.render();
  return app;
}

test('renueva en tres vencimientos consecutivos usando cada refresh rotado', async () => {
  const calls = [];
  const app = await signedIn(async token => {
    calls.push(token);
    return { access_token: `access-${calls.length}`, refresh_token: `refresh-${calls.length}` };
  });
  try {
    for (let index = 0; index < 3; index++) {
      assert.equal(await app.unauthorized(`access-${index}`), `access-${index + 1}`);
      assert.equal(app.render().accessToken, `access-${index + 1}`);
    }
    assert.deepEqual(calls, ['refresh-0', 'refresh-1', 'refresh-2']);
  } finally { app.unmount(); }
});

test('401 simultáneos comparten una renovación y un 401 tardío usa el token actual', async () => {
  let complete, calls = 0;
  const app = await signedIn(() => {
    calls++;
    return new Promise(resolve => { complete = resolve; });
  });
  try {
    const first = app.unauthorized('access-0');
    const second = app.unauthorized('access-0');
    assert.equal(calls, 1);
    complete({ access_token: 'access-1', refresh_token: 'refresh-1' });
    assert.deepEqual(await Promise.all([first, second]), ['access-1', 'access-1']);
    app.render();
    assert.equal(await app.unauthorized('access-0'), 'access-1');
    assert.equal(calls, 1);
  } finally { app.unmount(); }
});

test('una renovación pendiente no restaura una sesión cerrada', async () => {
  let complete;
  const app = await signedIn(() => new Promise(resolve => { complete = resolve; }));
  try {
    const pending = app.unauthorized('access-0');
    await app.render().signOut();
    complete({ access_token: 'access-1', refresh_token: 'refresh-1' });
    assert.equal(await pending, null);
    assert.equal(app.render().session, null);
  } finally { app.unmount(); }
});

test('si el backend rechaza la renovación se limpia la sesión', async () => {
  const app = await signedIn(async () => { throw new Error('Refresh revocado'); });
  try {
    assert.equal(await app.unauthorized('access-0'), null);
    assert.equal(app.render().session, null);
  } finally { app.unmount(); }
});
