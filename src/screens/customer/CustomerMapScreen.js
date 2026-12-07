import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ClientScreen, Head, Info, Primary, SectionLabel } from '../../components/layout';
import { useAuth } from '../../context/AuthContext';
import { getCustomerShelves } from '../../services/customerService';
import { colors as C } from '../../theme/colors';
import PublishedMap from '../../components/maps/PublishedMap';
import BranchSelector from '../../components/BranchSelector';
import { useCustomerBranches } from '../../utils/useCustomerBranches';

export default function CustomerMapScreen({ go, back, params }) {
  const { accessToken } = useAuth();

  const branchState = useCustomerBranches(accessToken, params?.branchId);
  const { branchId: selectedBranchId, loadingBranches, branchError, reloadBranches } = branchState;

  const [shelves, setShelves] = useState([]);
  const [shelfBranchId, setShelfBranchId] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingShelves, setLoadingShelves] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [mapGestureActive, setMapGestureActive] = useState(false);
  const shelfRequest = useRef({ id: 0 });

  const loadShelves = useCallback(async (branchId, pageNum, append) => {
    if (!accessToken || !branchId) return;
    const request = ++shelfRequest.current.id;
    if (append) setLoadingMore(true); else setLoadingShelves(true);
    setError(null);
    try {
      const data = await getCustomerShelves(accessToken, branchId, { page: pageNum, pageSize: 5 });
      if (request !== shelfRequest.current.id) return;
      const items = data.items || [];
      setShelves((prev) => (append ? [...prev, ...items] : items));
      setShelfBranchId(branchId);
      setPage(data.page || pageNum);
      setTotalPages(data.total_pages || 1);
    } catch (err) {
      if (request !== shelfRequest.current.id) return;
      setError(err.message || 'No se pudieron cargar los estantes.');
    } finally {
      if (request === shelfRequest.current.id) {
        if (append) setLoadingMore(false); else setLoadingShelves(false);
      }
    }
  }, [accessToken]);

  // Cargar estantes al cambiar sucursal
  useEffect(() => {
    if (!selectedBranchId) return;
    let isCurrent = true;
    const requestScope = shelfRequest.current;
    Promise.resolve().then(() => {
      if (!isCurrent) return;
      setShelves([]);
      setPage(1);
      setTotalPages(1);
      loadShelves(selectedBranchId, 1, false);
    });
    return () => { isCurrent = false; requestScope.id++; };
  }, [selectedBranchId, loadShelves]);

  const highlightedShelfId = params?.shelfId;
  const currentShelves = shelfBranchId === selectedBranchId ? shelves : [];

  return (
    <ClientScreen go={go} active="map" scrollEnabled={!mapGestureActive}>
      <Head back="Volver" onBack={back} big title="Mapa y estantes" subtitle="Distribución publicada y lista de ubicaciones" />

      <BranchSelector appearance="home" {...branchState} />
      {branchError ? <Info title="No pudimos cargar las tiendas">
        <Primary variant="light" onPress={reloadBranches}>Reintentar</Primary>
      </Info> : null}

      {selectedBranchId ? <PublishedMap branchId={selectedBranchId} accessToken={accessToken}
        highlightedShelfId={highlightedShelfId} onGestureActive={setMapGestureActive} /> : null}
      {selectedBranchId ? <>
      <SectionLabel>Lista de estantes</SectionLabel>
      {error ? (
        <View style={{ marginTop: 16 }}>
          <Info title="No pudimos cargar" text={error} />
          <Primary onPress={() => loadShelves(selectedBranchId, 1, false)}>Reintentar</Primary>
        </View>
      ) : null}

      {loadingShelves || (shelfBranchId !== selectedBranchId && !error) ? (
        <View style={{ marginTop: 16 }}><ActivityIndicator color={C.navy} /></View>
      ) : currentShelves.length === 0 && !error && !loadingBranches ? (
        <View style={{ marginTop: 16 }}>
          <Info title="Sin estantes" text="Esta sucursal aún no tiene estantes registrados." />
        </View>
      ) : (
        <View style={{ marginTop: 16, gap: 12 }}>
          {currentShelves.map((shelf) => {
            const highlighted = highlightedShelfId && String(highlightedShelfId) === String(shelf.id);
            return (
              <View
                key={shelf.id}
                style={{
                  borderWidth: highlighted ? 2 : 1,
                  borderColor: highlighted ? C.navy : C.border,
                  borderRadius: 12,
                  padding: 12,
                  backgroundColor: C.field,
                }}
              >
                <Text style={{ fontSize: 16, fontWeight: '600', color: C.text }}>{shelf.name}</Text>
                {shelf.location ? (
                  <Text style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>{shelf.location}</Text>
                ) : (
                  <Text style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>Sin ubicación registrada</Text>
                )}
                <Text style={{ fontSize: 13, color: C.text, marginTop: 8 }}>
                  {shelf.product_count} producto{shelf.product_count === 1 ? '' : 's'}
                  {shelf.guide_count > 0 ? ` · ${shelf.guide_count} con guía` : ''}
                </Text>
                <View style={{ marginTop: 8 }}>
                  <Primary variant="light" onPress={() => go('search', { shelfId: shelf.id, branchId: selectedBranchId })}>
                    Ver productos de este estante
                  </Primary>
                </View>
              </View>
            );
          })}

          {page < totalPages ? (
            <Primary loading={loadingMore} onPress={() => loadShelves(selectedBranchId, page + 1, true)}>
              Cargar más estantes
            </Primary>
          ) : null}
        </View>
      )}
      </> : null}
    </ClientScreen>
  );
}
