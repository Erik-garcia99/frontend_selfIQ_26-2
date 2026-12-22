import * as SecureStore from 'expo-secure-store';

// Preferencia local por persona y organización, nunca por access token.
export function createBranchSelectionStore(storage) {
  const selected = new Map(), writes = new Map();
  const keyFor = user => user?.id && user?.organization_id
    ? `selfiq_branch_v1.${user.organization_id}.${user.id}` : null;
  return {
    async read(user) {
      const key = keyFor(user);
      if (!key) return null;
      if (selected.has(key)) return selected.get(key);
      let value = null;
      try { value = await storage.getItemAsync(key); } catch { /* Sin almacenamiento nativo. */ }
      // Una lectura lenta no puede deshacer una elección más reciente.
      if (!selected.has(key)) selected.set(key, value);
      return selected.get(key);
    },
    remember(user, branchId) {
      const key = keyFor(user);
      if (!key || !branchId) return Promise.resolve();
      selected.set(key, branchId);
      const write = (writes.get(key) || Promise.resolve())
        .then(() => storage.setItemAsync(key, branchId))
        .catch(() => { /* Conservar la elección en memoria si falla el dispositivo. */ });
      writes.set(key, write);
      return write;
    },
  };
}

export const branchSelection = createBranchSelectionStore(SecureStore);
