import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ClientBottomNav, Primary } from '../../components/layout';
import { useAuth } from '../../context/AuthContext';
import { getCustomerShelves } from '../../services/customerService';
import { MapHeader, MapPage } from '../../components/maps/MapUI';
import PublishedMap from '../../components/maps/PublishedMap';
import BranchSelector from '../../components/BranchSelector';
import { useCustomerBranches } from '../../utils/useCustomerBranches';
import { customerMapStyles as S } from '../../theme/customerMap';

export default function CustomerMapScreen({ go, back, params }) {
  const { accessToken } = useAuth();

  const branchState = useCustomerBranches(accessToken, params?.branchId, !!params?.shelfId);
  const { branches, branchId: selectedBranchId, loadingBranches, branchError, reloadBranches } = branchState;

  const [shelves, setShelves] = useState([]);
  const [shelfBranchId, setShelfBranchId] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingShelves, setLoadingShelves] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [mapGestureActive, setMapGestureActive] = useState(false);
  const shelfRequest = useRef({ id: 0 });

  const loadShelves = useCallback(async (branchId, pageNum, append) => {
    if (!accessToken || !branchId) return;
    const request = ++shelfRequest.current.id;
    if (append) setLoadingMore(true); else setLoadingShelves(true);
    setError(false);
    try {
      const data = await getCustomerShelves(accessToken, branchId, { page: pageNum, pageSize: 5 });
      if (request !== shelfRequest.current.id) return;
      const items = data.items || [];
      setShelves((prev) => (append ? [...prev, ...items] : items));
      setShelfBranchId(branchId);
      setPage(data.page || pageNum);
      setTotalPages(data.total_pages || 1);
    } catch {
      if (request !== shelfRequest.current.id) return;
      setError(true);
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

  const selectedBranch = branches.find(item => item.id === selectedBranchId);
  const highlightedShelfId = params?.shelfId;
  const currentShelves = shelfBranchId === selectedBranchId ? shelves : [];

  return <MapPage go={go} active="map" nav={ClientBottomNav} styles={S}
    scrollEnabled={!mapGestureActive}>
    <MapHeader title="Mapa y estantes" subtitle={selectedBranch?.name}
      back={highlightedShelfId ? 'Buscar' : 'Volver'} plainBack={!highlightedShelfId} onBack={back} />

    <BranchSelector appearance="home" {...branchState} />
    {branchError ? <View style={S.noticeError}>
      <Text style={S.errorText}>No pudimos cargar las tiendas.</Text>
      <Primary variant="light" onPress={reloadBranches}>Reintentar</Primary>
    </View> : null}
    {!loadingBranches && !branchError && !branches.length ? <View style={S.notice}>
      <Text style={S.detail}>No hay tiendas disponibles.</Text>
    </View> : null}

    {selectedBranchId ? <PublishedMap branchId={selectedBranchId} accessToken={accessToken}
      appearance="customer" highlightedShelfId={highlightedShelfId} onGestureActive={setMapGestureActive} /> : null}

    {selectedBranchId ? <>
      <Text accessibilityRole="header" style={S.sectionTitle}>Lista de estantes</Text>
      {error ? <View style={S.noticeError}>
        <Text style={S.errorText}>No pudimos cargar los estantes. Revisa tu conexión e intenta de nuevo.</Text>
        <Primary variant="light" onPress={() => loadShelves(selectedBranchId, 1, false)}>Reintentar</Primary>
      </View> : null}

      {loadingShelves || (shelfBranchId !== selectedBranchId && !error) ? (
        <ActivityIndicator accessibilityLabel="Cargando estantes" />
      ) : currentShelves.length === 0 && !error && !loadingBranches ? (
        <View style={S.notice}>
          <Text style={S.detail}>Esta sucursal aún no tiene estantes registrados.</Text>
        </View>
      ) : !error ? (
        <View style={S.group}>
          {currentShelves.map((shelf, index) => {
            const highlighted = highlightedShelfId && String(highlightedShelfId) === String(shelf.id);
            return <View key={shelf.id} style={[S.row, index > 0 && S.separator]}>
              <View style={[S.shelf, highlighted && S.selected]}>
                <Text style={S.name}>{shelf.name}</Text>
                {shelf.location ? (
                  <Text style={S.detail}>{shelf.location}</Text>
                ) : (
                  <Text style={S.detail}>Sin ubicación registrada</Text>
                )}
                <Text style={S.count}>
                  {shelf.product_count} producto{shelf.product_count === 1 ? '' : 's'}
                  {shelf.guide_count > 0 ? ` · ${shelf.guide_count} con guía` : ''}
                </Text>
              </View>
              <Primary variant="light" onPress={() => go('search', { shelfId: shelf.id, branchId: selectedBranchId })}>
                Ver productos de este estante
              </Primary>
            </View>;
          })}

          {page < totalPages && !error ? (
            <Primary variant="light" loading={loadingMore}
              onPress={() => loadShelves(selectedBranchId, page + 1, true)}>
              Cargar más estantes
            </Primary>
          ) : null}
        </View>
      ) : null}
    </> : null}
  </MapPage>;
}
