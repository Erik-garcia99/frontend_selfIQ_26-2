import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { MAP_PALETTE } from '../../utils/mapEditor';
import { colors as C } from '../../theme/colors';
import { accountTokens as T } from '../../theme/account';

export default function MapPalette({ disabled, onAdd, onDrop, onGestureActive }) {
  const [type, setType] = useState('rectangle');
  const [dragging, setDragging] = useState(false);
  const current = useRef({ type, disabled, onDrop, onGestureActive });
  const drag = useRef(null);
  useEffect(() => { current.current = { type, disabled, onDrop, onGestureActive }; },
    [type, disabled, onDrop, onGestureActive]);
  useEffect(() => () => {
    if (drag.current) current.current.onGestureActive?.(false);
  }, []);
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !current.current.disabled,
    onMoveShouldSetPanResponder: () => !current.current.disabled,
    onPanResponderGrant: event => {
      drag.current = { type: current.current.type, x: event.nativeEvent.pageX, y: event.nativeEvent.pageY,
        cancelled: event.nativeEvent.touches.length > 1 };
      setDragging(true); current.current.onGestureActive?.(true);
    },
    onPanResponderStart: event => {
      if (drag.current && event.nativeEvent.touches.length > 1) drag.current.cancelled = true;
    },
    onPanResponderMove: event => {
      if (drag.current && event.nativeEvent.touches.length > 1) drag.current.cancelled = true;
    },
    onPanResponderRelease: event => {
      const start = drag.current;
      drag.current = null; setDragging(false);
      if (start && !start.cancelled && !current.current.disabled) {
        const { pageX, pageY } = event.nativeEvent;
        if (Math.hypot(pageX - start.x, pageY - start.y) > 6)
          current.current.onDrop(start.type, { x: pageX, y: pageY });
      }
      current.current.onGestureActive?.(false);
    },
    onPanResponderTerminate: () => {
      drag.current = null; setDragging(false); current.current.onGestureActive?.(false);
    },
    onPanResponderTerminationRequest: () => false,
  }));
  const selected = MAP_PALETTE.find(item => item.type === type);
  return <View style={styles.palette}>
    <Text style={styles.title}>Figuras y referencias</Text>
    <View style={styles.options}>
      {MAP_PALETTE.map(item => <Pressable key={item.type} accessibilityRole="button"
        accessibilityLabel={`Elegir ${item.label.toLowerCase()}`} accessibilityState={{ selected: type === item.type, disabled }}
        disabled={disabled || dragging} onPress={() => setType(item.type)}
        style={[styles.button, type === item.type && styles.selected]}>
        <Text style={styles.text}>{item.label}</Text>
      </Pressable>)}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Agregar ${selected.label.toLowerCase()} al centro`}
      disabled={disabled || dragging} accessibilityState={{ disabled: disabled || dragging }}
      onPress={() => onAdd(type)} style={[styles.button, disabled && styles.disabled]}>
      <Text style={styles.text}>Agregar {selected.label.toLowerCase()} al centro</Text>
    </Pressable>
    <View {...responder.panHandlers} style={[styles.button, styles.drag, disabled && styles.disabled]}
      accessibilityLabel={`Arrastrar ${selected.label.toLowerCase()} al mapa`}>
      <Text style={styles.text}>{dragging ? 'Suelta dentro del mapa para colocar' : `Arrastra desde aquí: ${selected.label}`}</Text>
    </View>
    <Text style={styles.copy}>Elige una figura y agrégala al centro o arrástrala al recuadro. Soltar fuera no agrega nada.</Text>
  </View>;
}

const styles = StyleSheet.create({
  palette: { gap: 8 },
  title: { color: C.navy, fontSize: 17, fontWeight: '700' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 48, minWidth: 48, padding: 12, justifyContent: 'center',
    borderWidth: 1, borderColor: T.border, borderRadius: 12, backgroundColor: T.surface },
  selected: { borderColor: T.primary, backgroundColor: T.selected },
  drag: { borderStyle: 'dashed' },
  disabled: { opacity: 0.4 },
  text: { color: C.navy, fontWeight: '600' },
  copy: { color: C.muted, fontSize: 14, lineHeight: 21 },
});
