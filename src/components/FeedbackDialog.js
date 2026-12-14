import { Modal as NativeModal, Pressable, Text, View } from 'react-native';
import FeedbackIcon from './FeedbackIcon';
import { feedbackStyles as F } from '../theme/feedback';

// Resultado de una acción: tarjeta blanca, icono con color y palabra,
// una sola acción principal y cierre por fondo, botón o tecla Atrás.
export function FeedbackDialog({ visible = false, variant = 'success', title, message, code, hint, actionLabel = 'Entendido', onClose, busy = false }) {
  const error = variant === 'error';
  const close = () => { if (!busy) onClose?.(); };
  return <NativeModal transparent visible={visible} animationType="fade" onRequestClose={close}>
    <Pressable style={F.layer} onPress={close} accessible={false}>
      <Pressable style={F.panel} onPress={(event) => event.stopPropagation()}
        accessibilityRole="alert" accessibilityLiveRegion="assertive" accessibilityViewIsModal>
        <View style={[
          F.iconWrap,
          variant === 'success' && F.iconSuccess,
          variant === 'error' && F.iconError,
          variant === 'warning' && F.iconWarning,
          variant === 'info' && F.iconInfo,
        ]}>
          <FeedbackIcon variant={variant} />
        </View>
        <Text style={F.title}>{title}</Text>
        {error && code ? <Text selectable style={F.code}>Código de error: {code}</Text> : null}
        {message ? <Text style={F.message}>{message}</Text> : null}
        {hint ? <Text style={F.hint}>{hint}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Procesando' : actionLabel}
          disabled={busy} onPress={close}
          style={({ pressed }) => [F.action, busy && F.disabled, pressed && F.pressed]}>
          <Text style={F.actionText}>{busy ? 'Procesando…' : actionLabel}</Text>
        </Pressable>
      </Pressable>
    </Pressable>
  </NativeModal>;
}
