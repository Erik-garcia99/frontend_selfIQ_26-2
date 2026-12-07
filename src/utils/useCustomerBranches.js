import { useEffect, useState } from 'react';
import { getCustomerBranches } from '../services/customerService';

// Datos del cliente, independientes del contexto y los endpoints del personal.
export function useCustomerBranches(accessToken, initialBranchId = null) {
  const [selectedId, setSelectedId] = useState(initialBranchId);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ session: accessToken, branches: [], loading: true, error: '' });
  useEffect(() => {
    let active = true;
    (async () => {
      if (!accessToken) return;
      setResult(previous => ({
        session: accessToken, branches: previous.session === accessToken ? previous.branches : [],
        loading: true, error: '',
      }));
      try {
        let items = [];
        for (let page = 1, pages = 1; page <= pages; page++) {
          const data = await getCustomerBranches(accessToken, { page, pageSize: 5 });
          if (!active) return;
          items = items.concat(Array.isArray(data?.items) ? data.items : []);
          pages = data.total_pages || 1;
        }
        setSelectedId(previous => items.some(item => item.id === previous) ? previous
          : items.some(item => item.id === initialBranchId) ? initialBranchId : items[0]?.id || null);
        setResult({ session: accessToken, branches: items, loading: false, error: '' });
      } catch {
        if (active) setResult(previous => ({
          ...previous, session: accessToken, loading: false, error: 'No pudimos cargar las tiendas.',
        }));
      }
    })();
    return () => { active = false; };
  }, [accessToken, initialBranchId, attempt]);

  const branches = result.session === accessToken ? result.branches : [];
  const branchId = branches.some(branch => branch.id === selectedId) ? selectedId : null;
  const loadingBranches = result.session !== accessToken || result.loading;
  const branchError = result.session === accessToken ? result.error : '';
  return {
    branches, branchId, loadingBranches, branchError,
    selectBranch(id) {
      if (loadingBranches || branchError || !branches.some(branch => branch.id === id)) return false;
      setSelectedId(id);
      return true;
    },
    reloadBranches() {
      setResult(previous => ({ ...previous, loading: true, error: '' }));
      setAttempt(value => value + 1);
    },
  };
}
