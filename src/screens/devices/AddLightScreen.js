import { useRef, useState } from 'react';
import { useData, useDevices } from './DeviceUI';
import { Shell, Copy, ErrorNotice, LoadState, FieldCard, Primary, Info, SectionLabel, Choice, confirmDiscard } from './GuideUI';
import { validLight } from '../../services/deviceService';
import { guideControlError } from './guideControl';

export default function AddLightScreen({ go: navigate }) {
  const d = useDevices();
  const channels = useData('listLightChannels', { deviceId: d.device?.id });
  const guide = useData('getGuide', { deviceId: d.device?.id });
  const shelves = useData('listShelves');
  const products = useData('listShelfGuideProducts', { shelfId: d.draft.shelfId });
  const catalogue = useData('listProducts');
  const assignments = useData('listShelfProductAssignments');
  const associations = useData('listGuideAssociations');
  const [productId, setProductId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showCatalogue, setShowCatalogue] = useState(false);
  const lock = useRef(false);
  const lightRef = useRef(d.draft.id || null);
  const initialName = useRef(d.draft.name || '');
  const states = [channels, guide, shelves, products, associations, ...(showCatalogue ? [catalogue, assignments] : [])];
  const ready = states.every(state => !state.loading && !state.error);
  const configured = (guide.data?.lights || []).find(light => light.channel === d.draft.channel);
  const channel = (channels.data || []).find(item => item.id === d.draft.channel);
  // Solo productos del mismo estante que la luz: la guía no puede apuntar a otro.
  const shelfProductIds = new Set((assignments.data || [])
    .filter(row => row.shelfId === d.draft.shelfId).map(row => row.productId));
  const catalogueChoices = (catalogue.data || []).filter(product => shelfProductIds.has(product.id));
  const choices = [...(products.data || []), ...(showCatalogue ? catalogueChoices : [])];
  const selected = choices.find(product => product.id === productId);
  const rows = associations.data || [];
  const savedLight = d.draft.id;
  const available = channel && (savedLight ? configured?.id === savedLight : channel.available && !configured);
  const assigned = rows.some(row => row.productId === productId);
  const canSave = ready && available && validLight(d.draft) && selected && !assigned;

  async function save() {
    if (lock.current || !canSave) return;
    lock.current = true;
    setBusy(true);
    setError('');
    let lightId = lightRef.current || savedLight;
    try {
      if (!lightId) {
        const light = await d.mutate('addLight', {
          deviceId: d.device.id, name: d.draft.name.trim(),
          shelfId: d.draft.shelfId, channel: d.draft.channel,
        });
        if (!light?.id) throw new Error('not_confirmed');
        lightId = light.id; lightRef.current = light.id;
        d.setDraft({ ...d.draft, ...light, mode: 'add' });
        guide.reload();
      }
      const association = await d.mutate('assignGuideProduct', { productId, guidePointId: lightId });
      if (association?.productId !== productId) throw new Error('not_confirmed');
      navigate('guide');
    } catch (failure) {
      setError(lightId ? 'El LED está guardado, pero no se confirmó la asociación del producto. Puedes reintentar.' : guideControlError(failure));
      guide.reload();
      associations.reload();
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  function leave(route) {
    if (lock.current) return;
    confirmDiscard(!!d.draft.shelfId || !!productId || (d.draft.name || '').trim() !== initialName.current.trim(), () => navigate(route));
  }
  return <Shell go={leave} title={`Configurar LED ${d.draft.channel == null ? '' : d.draft.channel + 1}`} back="guide" busy={busy}>
    <FieldCard label="Nombre del LED" value={d.draft.name || ''} editable={!busy && !savedLight}
      onChangeText={name => d.setDraft({ ...d.draft, name })} />
    <SectionLabel>Estante</SectionLabel>
    <LoadState state={shelves}>
      {(shelves.data || []).map(shelf => <Choice key={shelf.id} selected={d.draft.shelfId === shelf.id} disabled={busy || !!savedLight}
        onPress={() => { d.setDraft({ ...d.draft, shelfId: shelf.id, shelfName: shelf.name }); setProductId(null); setShowCatalogue(false); setError(''); }}>
        {shelf.name}
      </Choice>)}
      {!shelves.data?.length && <Info>No hay estantes registrados en esta sucursal.</Info>}
    </LoadState>
    <SectionLabel>Producto</SectionLabel>
    {!d.draft.shelfId ? <Info>Selecciona un estante para ver sus productos.</Info> :
      <LoadState state={products}><LoadState state={associations}>
        {(products.data || []).map(product => {
          const association = rows.find(row => row.productId === product.id);
          return <Choice key={product.id} selected={productId === product.id} disabled={busy || !!association}
            onPress={() => setProductId(product.id)}>
            {`${product.name}${product.sku ? ` · ${product.sku}` : ''}${association ? ` · Ya usa LED ${association.channel + 1}` : ''}`}
          </Choice>;
        })}
        {!products.data?.length && <Info>Este estante aún no tiene productos con guía.</Info>}
      </LoadState></LoadState>}
    {d.draft.shelfId && <>
      <Primary variant="light" disabled={busy} onPress={() => { setShowCatalogue(!showCatalogue); setProductId(null); }}>
        {showCatalogue ? 'Cerrar catálogo' : 'Elegir otro producto del catálogo'}
      </Primary>
      {showCatalogue && <LoadState state={catalogue}><LoadState state={assignments}><LoadState state={associations}>
        {catalogueChoices.filter(product =>
          !(products.data || []).some(item => item.id === product.id) &&
          !rows.some(row => row.productId === product.id)).map(product =>
          <Choice key={product.id} selected={productId === product.id} disabled={busy}
            onPress={() => setProductId(product.id)}>
            {`${product.name}${product.sku ? ` · ${product.sku}` : ''}`}
          </Choice>)}
        {!catalogueChoices.some(product =>
          !(products.data || []).some(item => item.id === product.id) &&
          !rows.some(row => row.productId === product.id)) &&
          <Info>No hay otros productos de este estante sin LED asignado.</Info>}
      </LoadState></LoadState></LoadState>}
    </>}
    <LoadState state={channels}><LoadState state={guide}>
      {ready && !available && <Info>El LED seleccionado ya no está disponible. Vuelve a la guía y revisa su configuración.</Info>}
    </LoadState></LoadState>
    {savedLight && <Copy>Falta asociar el producto.</Copy>}
    <ErrorNotice message={error} />
    <Primary loading={busy} loadingLabel="Guardando…" disabled={!canSave} onPress={save}>Guardar LED y asociar producto</Primary>
  </Shell>;
}
