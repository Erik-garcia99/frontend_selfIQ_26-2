import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import MapScene from './MapScene';
import MapPalette from './MapPalette';
import { homeTokens as T } from '../../theme/home';
import { boundCamera, mapElementLabel, mapFigureHandles, mapKindLabels, mapPoint, mapTransform, pickMapElement,
  pickMapResizeHandle, touchFrame, zoomMap } from '../../utils/mapViewport';
import { MAX_MAP_ELEMENTS } from '../../utils/mapEditor';
import { MapDisclosure } from './MapUI';
import { mapStyles as S } from '../../theme/maps';
import MapFigureActions from './MapFigureActions';
import Svg, { Path } from 'react-native-svg';

const FIT = { zoom: 1, x: 0, y: 0 };

function MapControl({ label, children, icon, onPress, disabled = false, mapFirst = false }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[styles.control, mapFirst && S.target, disabled && styles.disabled]}>
    {icon || <Text style={styles.controlText}>{children}</Text>}
  </Pressable>;
}

export default function MapViewport(props) {
  // Cambiar proporciones reinicia solo la cámara del visor, no el borrador.
  return <MapViewportContent key={`${props.document.width}:${props.document.height}:${props.resetKey ?? 0}`} {...props} />;
}

export function MapViewportContent({ document, onGestureActive, selectedElementId,
  onSelectElement, onMoveElement, onResizeElement, onAddElement, onRotateElement,
  onRemoveElement, onDuplicateElement, selectionTools,
  rotationError = '', mode = 'pan', disabled = false, compact = false, mapFirst = false, tools, children }) {
  const [viewport, setViewport] = useState({ width: 0, height: 320 });
  const [camera, setCamera] = useState(FIT);
  const [localSelectedId, setLocalSelectedId] = useState(null);
  const [showFigureList, setShowFigureList] = useState(false);
  const selectedId = selectedElementId === undefined ? localSelectedId : selectedElementId;
  const cameraRef = useRef(FIT);
  const gesture = useRef(null);
  const viewportRef = useRef(null);
  const mounted = useRef(true);
  const context = useRef({ document, viewport, onGestureActive, selectedId,
    onSelectElement, onMoveElement, onResizeElement, onAddElement, mode, disabled, mapFirst });
  const selected = document.elements.find(item => item.id === selectedId);
  const ready = viewport.width > 0;
  const editing = Boolean(onMoveElement);

  useEffect(() => {
    context.current = { document, viewport, onGestureActive, selectedId,
      onSelectElement, onMoveElement, onResizeElement, onAddElement, mode, disabled, mapFirst };
  }, [document, viewport, onGestureActive, selectedId, onSelectElement, onMoveElement, onResizeElement, onAddElement, mode, disabled, mapFirst]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; context.current.onGestureActive?.(false); };
  }, []);

  // El inicializador solo registra callbacks. Las refs se leen en los eventos;
  // conservar el responder evita reiniciarlo al mover una figura cada frame.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => {
    const update = next => {
      const { document, viewport } = context.current;
      cameraRef.current = boundCamera(document, viewport, next);
      setCamera(cameraRef.current);
    };
    const finish = () => { gesture.current = null; context.current.onGestureActive?.(false); };
    const select = id => {
      setLocalSelectedId(id);
      context.current.onSelectElement?.(id);
    };
    const transition = touches => {
      const start = gesture.current, frame = touchFrame(touches);
      if (!start || !frame || start.wait || frame.count === start.frame.count) return;
      // Tras el zoom no arrastrar accidentalmente con el dedo que queda.
      if ((start.frame.count > 1 && frame.count === 1) || touches.length > 2) {
        gesture.current = { ...start, moved: true, wait: true };
        return;
      }
      gesture.current = { frame, camera: cameraRef.current, moved: true, element: null, corner: null };
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => context.current.viewport.width > 0,
      onMoveShouldSetPanResponder: () => context.current.viewport.width > 0,
      onPanResponderGrant: event => {
        const { document, viewport, disabled, onMoveElement, onResizeElement, mode, selectedId, onGestureActive, mapFirst } = context.current;
        const frame = touchFrame(event.nativeEvent.touches);
        if (!frame) return;
        let element = null, corner = null;
        if (!disabled && onResizeElement && mode === 'move' && frame.count === 1) {
          corner = pickMapResizeHandle(document, viewport, cameraRef.current, selectedId, frame.center, mapFirst);
          if (corner) element = document.elements.find(item => item.id === selectedId);
        }
        if (!element && !disabled && onMoveElement && mode === 'move' && frame.count === 1) {
          // Priorizar la selección actual permite mover figuras superpuestas.
          const selectedOnly = { ...document, elements: document.elements.filter(item => item.id === selectedId) };
          const id = pickMapElement(selectedOnly, viewport, cameraRef.current, frame.center)
            || pickMapElement(document, viewport, cameraRef.current, frame.center);
          element = document.elements.find(item => item.id === id) || null;
          select(id);
        }
        gesture.current = { frame, camera: cameraRef.current, moved: frame.count > 1,
          element, corner, mode, scale: mapTransform(document, viewport, cameraRef.current).scale };
        onGestureActive?.(true);
      },
      onPanResponderStart: event => transition(event.nativeEvent.touches),
      onPanResponderEnd: event => transition(event.nativeEvent.touches),
      onPanResponderMove: event => {
        const { document, viewport, disabled, onMoveElement, onResizeElement, mode } = context.current;
        const frame = touchFrame(event.nativeEvent.touches);
        const start = gesture.current;
        if (!frame || !start) return;
        if (start.wait) return;
        if (event.nativeEvent.touches.length > 2) {
          gesture.current = { ...start, moved: true, wait: true };
          return;
        }
        if (frame.count !== start.frame.count) {
          transition(event.nativeEvent.touches);
          return;
        }
        const dx = frame.center.x - start.frame.center.x;
        const dy = frame.center.y - start.frame.center.y;
        if (Math.hypot(dx, dy) > 6 || frame.count > 1) start.moved = true;
        if (start.element && frame.count === 1 && !disabled && mode === start.mode) {
          if (start.moved && start.corner && mode === 'move')
            onResizeElement?.(start.element.id, start.element, start.corner, dx / start.scale, dy / start.scale);
          else if (start.moved && mode === 'move') onMoveElement?.(start.element.id,
            start.element.x + dx / start.scale, start.element.y + dy / start.scale);
          return;
        }
        const next = frame.count > 1 && start.frame.distance > 0
          ? zoomMap(document, viewport, start.camera, frame.distance / start.frame.distance, start.frame.center)
          : start.camera;
        update({ ...next, x: next.x + dx, y: next.y + dy });
      },
      onPanResponderRelease: () => {
        const { document, viewport, disabled } = context.current;
        const start = gesture.current;
        if (start && !start.moved && !start.corner && !disabled)
          select(pickMapElement(document, viewport, cameraRef.current, start.frame.center));
        finish();
      },
      onPanResponderTerminate: finish,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
    });
  });

  function update(next) {
    cameraRef.current = boundCamera(document, viewport, next);
    setCamera(cameraRef.current);
  }

  function drop(type, page) {
    // Medir al soltar evita usar coordenadas anteriores al scroll. pageX/pageY
    // y measure() usan el mismo origen (la raíz de React Native).
    const originalDocument = context.current.document;
    viewportRef.current?.measure((_x, _y, width, height, pageX, pageY) => {
      const current = context.current;
      if (!mounted.current || current.disabled || !current.onAddElement
          || current.document !== originalDocument || !width || !height) return;
      const point = { x: page.x - pageX, y: page.y - pageY };
      if (point.x < 0 || point.y < 0 || point.x > width || point.y > height) return;
      const local = mapPoint(current.document, current.viewport, cameraRef.current, point);
      if (local.x >= 0 && local.y >= 0 && local.x <= current.document.width && local.y <= current.document.height)
        current.onAddElement(type, local);
    });
  }

  const zoomControls = <View style={styles.controls}>
    <MapControl mapFirst={mapFirst} label="Alejar mapa" disabled={!ready || camera.zoom <= 1}
      onPress={() => update(zoomMap(document, viewport, cameraRef.current, 1 / 1.5))}>−</MapControl>
    <MapControl mapFirst={mapFirst} label="Acercar mapa" disabled={!ready || camera.zoom >= 8}
      onPress={() => update(zoomMap(document, viewport, cameraRef.current, 1.5))}>+</MapControl>
    <MapControl mapFirst={mapFirst} label="Ajustar mapa a pantalla" disabled={!ready} onPress={() => update(FIT)}>Ajustar a pantalla</MapControl>
  </View>;
  const panControls = <View style={styles.controls}>
    {[
      ['←', 'izquierda', -60, 0, 'M19 12H5m7-7-7 7 7 7'],
      ['↑', 'arriba', 0, -60, 'M12 19V5m-7 7 7-7 7 7'],
      ['↓', 'abajo', 0, 60, 'M12 5v14m-7-7 7 7 7-7'],
      ['→', 'derecha', 60, 0, 'M5 12h14m-7-7 7 7-7 7'],
    ].map(([symbol, label, dx, dy, path]) => <MapControl key={label} mapFirst={mapFirst}
      label={`Mover vista hacia ${label}`} disabled={!ready || camera.zoom <= 1}
      icon={mapFirst ? <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={T.primary}
        strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" accessible={false}>
        <Path d={path} />
      </Svg> : undefined}
      onPress={() => update({ ...cameraRef.current, x: cameraRef.current.x - dx, y: cameraRef.current.y - dy })}>
      {symbol}
    </MapControl>)}
  </View>;

  return <View style={styles.card}>
    {!mapFirst ? <Text accessibilityRole="header" style={styles.title}>{compact ? 'Toca una figura para elegir su estante' : editing ? 'Editor del mapa' : 'Vista previa del mapa'}</Text> : null}
    {!compact && !mapFirst ? <Text style={styles.copy}>Vista desde arriba · sin escala real. La cuadrícula solo sirve de orientación.</Text> : null}
    {onAddElement && !mapFirst ? <MapPalette disabled={disabled || !ready || document.elements.length >= MAX_MAP_ELEMENTS}
      onAdd={onAddElement} onDrop={drop} onGestureActive={onGestureActive} /> : null}
    <View ref={viewportRef} collapsable={false} style={[styles.viewport, mapFirst && S.viewport]} onLayout={event => {
      const { width, height } = event.nativeEvent.layout;
      if (width > 0 && height > 0 && (width !== viewport.width || height !== viewport.height)) {
        setViewport({ width, height }); cameraRef.current = FIT; setCamera(FIT);
        gesture.current = null; onGestureActive?.(false);
      }
    }}>
      {ready ? <View pointerEvents="none">
        <MapScene document={document} viewport={viewport} camera={camera} selectedId={selectedId}
          cornerActions={mapFirst} resizeHandles={Boolean(onResizeElement) && mode === 'move' && !disabled} />
      </View> : <Text style={styles.copy}>Preparando el área…</Text>}
      <View style={StyleSheet.absoluteFill} accessible={false} {...responder.panHandlers} />
      {mapFirst && ready && selected && mode === 'move' && !disabled ? <MapFigureActions
        handles={mapFigureHandles(document, viewport, camera, selectedId)} elementId={selectedId}
        onRemove={onRemoveElement} onDuplicate={document.elements.length < MAX_MAP_ELEMENTS ? onDuplicateElement : undefined} /> : null}
    </View>
    {mapFirst ? <View style={S.navigation}>{zoomControls}{panControls}</View> : null}
    {children}
    {selectionTools}
    {selected && onRotateElement && mode !== 'review' ? <View style={{ gap: 8 }}>
      <Text style={styles.title}>Orientación de {mapElementLabel(selected)}</Text>
      <View style={styles.controls}>
        <MapControl mapFirst={mapFirst} label="Girar figura 90 grados a la izquierda" disabled={disabled}
          onPress={() => onRotateElement(selected.id, -90)}>↶ Girar izquierda 90°</MapControl>
        <MapControl mapFirst={mapFirst} label="Girar figura 90 grados a la derecha" disabled={disabled}
          onPress={() => onRotateElement(selected.id, 90)}>↷ Girar derecha 90°</MapControl>
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.copy}>Giro actual: {selected.rotation || 0}°. Un giro de 90° cambia de horizontal a vertical.</Text>
      {rotationError ? <Text accessibilityLiveRegion="polite" style={styles.copy}>{rotationError}</Text> : null}
    </View> : null}
    {!mapFirst ? zoomControls : null}
    {!compact ? <Text accessibilityLiveRegion="polite" style={styles.copy}>Acercamiento: {Math.round(camera.zoom * 100)} %</Text> : null}
    {tools}
    {mapFirst && onAddElement ? <MapDisclosure title="Agregar figuras" disabled={disabled}>
      <MapPalette disabled={disabled || !ready || document.elements.length >= MAX_MAP_ELEMENTS}
        onAdd={onAddElement} onDrop={drop} onGestureActive={onGestureActive} />
    </MapDisclosure> : null}
    {!compact && !mapFirst ? panControls : null}
    {!compact && !mapFirst ? <Text style={styles.copy}>{editing && mode === 'move'
      ? 'Selecciona una figura y arrastra uno de sus puntos verdes: hacia afuera agranda y hacia adentro reduce. Arrastra el centro para moverla. Dos dedos siempre acercan o alejan el mapa.'
      : 'Pellizca para acercar y arrastra dentro del recuadro. Para recorrer la pantalla, desliza fuera del mapa. También puedes usar los botones.'}</Text> : null}
    {compact && !mapFirst && document.elements.length ? <MapControl
      label={showFigureList ? 'Ocultar lista de figuras' : 'Elegir figura desde una lista'}
      onPress={() => setShowFigureList(value => !value)}>{showFigureList ? 'Ocultar lista de figuras' : 'Elegir figura desde una lista'}</MapControl> : null}
    {!document.elements.length ? <Text style={styles.copy}>{editing
      ? 'El área está lista. Elige una figura en la paleta para empezar.'
      : 'El área está lista. Aún no hay figuras.'}</Text> : <>
      {!mapFirst && (!compact || showFigureList) ? <>
      <Text style={styles.title}>{editing ? 'Figuras del borrador' : 'Figuras del mapa'}</Text>
      {document.elements.map(element => <Pressable key={element.id} accessibilityRole="button"
        accessibilityState={{ selected: element.id === selectedId }}
        disabled={disabled} onPress={() => { setLocalSelectedId(element.id); onSelectElement?.(element.id); }}
        style={[styles.item, mapFirst && S.target, element.id === selectedId && (mapFirst ? S.selected : styles.selected)]}>
        <Text style={styles.controlText}>{mapElementLabel(element)}</Text>
      </Pressable>)}
      </> : null}
    </>}
    {selected && !compact ? <Text accessibilityLiveRegion="polite" style={styles.copy}>
      Seleccionado: {mapElementLabel(selected)} · {mapKindLabels[selected.kind]}.
    </Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  title: { color: T.text, fontSize: 18, fontWeight: '600' },
  copy: { color: T.secondary, fontSize: 14, lineHeight: 21 },
  viewport: { height: 320, width: '100%', overflow: 'hidden', backgroundColor: T.background,
    borderRadius: 24, borderWidth: 1, borderColor: T.border },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  control: { minHeight: 48, minWidth: 48, paddingHorizontal: 16, alignItems: 'center',
    justifyContent: 'center', backgroundColor: T.soft, borderWidth: 1, borderColor: T.border, borderRadius: 24 },
  controlText: { color: T.primary, fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  item: { minHeight: 48, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: T.border },
  selected: { backgroundColor: T.selected, borderColor: T.primary },
});
