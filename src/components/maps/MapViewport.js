import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import MapScene from './MapScene';
import MapPalette from './MapPalette';
import { colors as C } from '../../theme/colors';
import { boundCamera, mapElementLabel, mapKindLabels, mapPoint, mapTransform, pickMapElement,
  pickMapResizeHandle, touchFrame, zoomMap } from '../../utils/mapViewport';
import { MAX_MAP_ELEMENTS } from '../../utils/mapEditor';

const FIT = { zoom: 1, x: 0, y: 0 };

function MapControl({ label, children, onPress, disabled = false }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[styles.control, disabled && styles.disabled]}>
    <Text style={styles.controlText}>{children}</Text>
  </Pressable>;
}

export default function MapViewport(props) {
  // Cambiar proporciones reinicia solo la cámara del visor, no el borrador.
  return <MapViewportContent key={`${props.document.width}:${props.document.height}:${props.resetKey ?? 0}`} {...props} />;
}

export function MapViewportContent({ document, onGestureActive, selectedElementId,
  onSelectElement, onMoveElement, onResizeElement, onAddElement, onRotateElement,
  rotationError = '', mode = 'pan', disabled = false, compact = false, children }) {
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
    onSelectElement, onMoveElement, onResizeElement, onAddElement, mode, disabled });
  const selected = document.elements.find(item => item.id === selectedId);
  const ready = viewport.width > 0;
  const editing = Boolean(onMoveElement);

  useEffect(() => {
    context.current = { document, viewport, onGestureActive, selectedId,
      onSelectElement, onMoveElement, onResizeElement, onAddElement, mode, disabled };
  }, [document, viewport, onGestureActive, selectedId, onSelectElement, onMoveElement, onResizeElement, onAddElement, mode, disabled]);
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
        const { document, viewport, disabled, onMoveElement, onResizeElement, mode, selectedId, onGestureActive } = context.current;
        const frame = touchFrame(event.nativeEvent.touches);
        if (!frame) return;
        let element = null, corner = null;
        if (!disabled && onResizeElement && mode === 'move' && frame.count === 1) {
          corner = pickMapResizeHandle(document, viewport, cameraRef.current, selectedId, frame.center);
          if (corner) element = document.elements.find(item => item.id === selectedId);
        }
        if (!element && !disabled && onMoveElement && mode === 'move' && frame.count === 1) {
          // La selección por lista permite mover una figura que está debajo.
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

  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>{compact ? 'Toca una figura para elegir su estante' : editing ? 'Editor del mapa' : 'Vista previa del mapa'}</Text>
    {!compact ? <Text style={styles.copy}>Vista desde arriba · sin escala real. La cuadrícula solo sirve de orientación.</Text> : null}
    {onAddElement ? <MapPalette disabled={disabled || !ready || document.elements.length >= MAX_MAP_ELEMENTS}
      onAdd={onAddElement} onDrop={drop} onGestureActive={onGestureActive} /> : null}
    <View ref={viewportRef} collapsable={false} style={styles.viewport} onLayout={event => {
      const { width, height } = event.nativeEvent.layout;
      if (width > 0 && height > 0 && (width !== viewport.width || height !== viewport.height)) {
        setViewport({ width, height }); cameraRef.current = FIT; setCamera(FIT);
        gesture.current = null; onGestureActive?.(false);
      }
    }}>
      {ready ? <View pointerEvents="none">
        <MapScene document={document} viewport={viewport} camera={camera} selectedId={selectedId}
          resizeHandles={Boolean(onResizeElement) && mode === 'move' && !disabled} />
      </View> : <Text style={styles.copy}>Preparando el área…</Text>}
      <View style={StyleSheet.absoluteFill} accessible={false} {...responder.panHandlers} />
    </View>
    {children}
    {selected && onRotateElement && mode !== 'review' ? <View style={{ gap: 8 }}>
      <Text style={styles.title}>Orientación de {mapElementLabel(selected)}</Text>
      <View style={styles.controls}>
        <MapControl label="Girar figura 90 grados a la izquierda" disabled={disabled}
          onPress={() => onRotateElement(selected.id, -90)}>↶ Girar izquierda 90°</MapControl>
        <MapControl label="Girar figura 90 grados a la derecha" disabled={disabled}
          onPress={() => onRotateElement(selected.id, 90)}>↷ Girar derecha 90°</MapControl>
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.copy}>Giro actual: {selected.rotation || 0}°. Un giro de 90° cambia de horizontal a vertical.</Text>
      {rotationError ? <Text accessibilityLiveRegion="polite" style={styles.copy}>{rotationError}</Text> : null}
    </View> : null}
    <View style={styles.controls}>
      <MapControl label="Alejar mapa" disabled={!ready || camera.zoom <= 1}
        onPress={() => update(zoomMap(document, viewport, cameraRef.current, 1 / 1.5))}>−</MapControl>
      <MapControl label="Acercar mapa" disabled={!ready || camera.zoom >= 8}
        onPress={() => update(zoomMap(document, viewport, cameraRef.current, 1.5))}>+</MapControl>
      <MapControl label="Ajustar mapa a pantalla" disabled={!ready} onPress={() => update(FIT)}>Ajustar a pantalla</MapControl>
    </View>
    {!compact ? <Text accessibilityLiveRegion="polite" style={styles.copy}>Acercamiento: {Math.round(camera.zoom * 100)} %</Text> : null}
    {!compact ? <View style={styles.controls}>
      {[['←', 'izquierda', -60, 0], ['↑', 'arriba', 0, -60], ['↓', 'abajo', 0, 60], ['→', 'derecha', 60, 0]].map(([icon, label, dx, dy]) =>
        <MapControl key={label} label={`Mover vista hacia ${label}`} disabled={!ready || camera.zoom <= 1}
          onPress={() => update({ ...cameraRef.current, x: cameraRef.current.x - dx, y: cameraRef.current.y - dy })}>{icon}</MapControl>)}
    </View> : null}
    {!compact ? <Text style={styles.copy}>{editing && mode === 'move'
      ? 'Selecciona una figura y arrastra uno de sus puntos verdes: hacia afuera agranda y hacia adentro reduce. Arrastra el centro para moverla. Dos dedos siempre acercan o alejan el mapa.'
      : 'Pellizca para acercar y arrastra dentro del recuadro. Para recorrer la pantalla, desliza fuera del mapa. También puedes usar los botones.'}</Text> : null}
    {compact && document.elements.length ? <MapControl
      label={showFigureList ? 'Ocultar lista de figuras' : 'Elegir figura desde una lista'}
      onPress={() => setShowFigureList(value => !value)}>{showFigureList ? 'Ocultar lista de figuras' : 'Elegir figura desde una lista'}</MapControl> : null}
    {!document.elements.length ? <Text style={styles.copy}>{editing
      ? 'El área está lista. Elige una figura en la paleta para empezar.'
      : 'El área está lista. Aún no hay figuras.'}</Text> : <>
      {!compact || showFigureList ? <>
      <Text style={styles.title}>{editing ? 'Figuras del borrador' : 'Figuras del mapa'}</Text>
      {document.elements.map(element => <Pressable key={element.id} accessibilityRole="button"
        accessibilityState={{ selected: element.id === selectedId }}
        disabled={disabled} onPress={() => { setLocalSelectedId(element.id); onSelectElement?.(element.id); }}
        style={[styles.item, element.id === selectedId && styles.selected]}>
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
  title: { color: C.navy, fontSize: 17, fontWeight: '700' },
  copy: { color: C.muted, fontSize: 14, lineHeight: 21 },
  viewport: { height: 320, width: '100%', overflow: 'hidden', backgroundColor: '#edf1f5',
    borderRadius: 16, borderWidth: 1, borderColor: C.border },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  control: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, alignItems: 'center',
    justifyContent: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: C.border, borderRadius: 12 },
  controlText: { color: C.navy, fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  item: { minHeight: 44, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: C.border },
  selected: { backgroundColor: '#e0f3ef', borderColor: '#006b65' },
});
