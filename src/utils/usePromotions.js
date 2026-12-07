import { useCallback, useEffect, useState } from 'react';
import { listPromotions } from '../services/promotionService';
import { describeError } from './errorMessages';

const empty = { items: [], total: 0, totalPages: 1 };

/**
 * Lista real de promociones de la sucursal. El servidor decide la vista por
 * defecto (publicadas y vigentes) y el total; aquí no se calculan recuentos
 * sobre una página recortada.
 */
export function usePromotions({ accessToken, branchId, q = '', status = '', page = 1, pageSize = 10 }) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({ loading: true, error: '', ...empty });
  const key = `${accessToken}|${branchId}|${q}|${status}|${page}|${version}`;
  const [previousKey, setPreviousKey] = useState(key);
  // Reiniciar durante el render evita cascadas de renders dentro del effect.
  if (previousKey !== key) {
    setPreviousKey(key);
    setState({ loading: true, error: '', ...empty });
  }
  const reload = useCallback(() => setVersion(value => value + 1), []);

  useEffect(() => {
    if (!branchId || !accessToken) return undefined;
    let active = true;
    listPromotions(accessToken, branchId, { q, status, page, pageSize }).then(data => {
      if (!active) return;
      setState({
        loading: false,
        error: '',
        items: Array.isArray(data?.items) ? data.items : [],
        total: Number(data?.total || 0),
        totalPages: Math.max(1, Number(data?.total_pages || 1)),
      });
    }).catch(error => {
      if (active) setState({ loading: false, error: describeError(error).message, ...empty });
    });
    return () => { active = false; };
  }, [accessToken, branchId, q, status, page, pageSize, version]);

  if (!branchId || !accessToken) return { loading: false, error: '', ...empty, reload };
  return { ...state, reload };
}
