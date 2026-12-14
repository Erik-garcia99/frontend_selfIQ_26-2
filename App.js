import { StatusBar } from 'expo-status-bar';
import { KeyboardAvoidingView, View } from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
  initialWindowMetrics,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { AppNavigator } from './src/app/AppNavigator';
import { SafeInsetsContext } from './src/components/safeArea';
import { configureDeviceAdapter } from './src/services/deviceService';
import { deviceAdapter } from './src/services/deviceAdapter';
import { colors } from './src/theme/colors';
configureDeviceAdapter(deviceAdapter);

function AppShell() {
  const insets = useSafeAreaInsets();
  return <SafeInsetsContext.Provider value={insets}>
    {/* Una sola compensación para todas las pantallas, también en Android
        edge-to-edge. Fuera del área segura: las coordenadas parten de la ventana. */}
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar style="dark" />
        <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
          <AuthProvider><AppNavigator /></AuthProvider>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </SafeInsetsContext.Provider>;
}

export default function App() {
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}>
    <AppShell />
  </SafeAreaProvider>;
}
