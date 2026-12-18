import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { ClientBottomNav } from '../../components/layout';
import { useAuth } from '../../context/AuthContext';
import { loginLogo } from '../../theme/assets';
import { getCustomerHome } from '../../services/customerService';
import { branchOpeningStatus, formatOperatingDays } from '../../utils/branchStatus';
import { useSafeInsets } from '../../components/safeArea';
import ArrowUpRight from '../../components/ArrowUpRight';
import NoReading from '../../components/NoReading';
import { customerHomeStyles as S, customerHomeTokens as C } from '../../theme/customerHome';
import BranchSelector from '../../components/BranchSelector';
import { useCustomerBranches } from '../../utils/useCustomerBranches';
import CustomerInboxLink from './CustomerInboxLink';
import { createAforoPoller } from '../../utils/aforoPolling';

const AFORO = {
  available: {
    title: 'Aforo disponible', badge: 'Disponible', tone: 'ok',
    desc: 'Puedes ingresar con comodidad. Hay espacio suficiente en la tienda.',
  },
  near: {
    title: 'Cerca del límite', badge: 'Afluencia alta', tone: 'medium',
    desc: 'Afluencia elevada en el local. Podrías encontrar filas o demoras.',
  },
  full: {
    title: 'Aforo lleno', badge: 'Lleno', tone: 'full',
    desc: 'Capacidad máxima alcanzada. Te sugerimos esperar unos minutos antes de ingresar.',
  },
  no_data: {
    title: 'Sin información reciente', badge: 'Sin datos', tone: 'neutral',
    desc: 'No hay lectura reciente de aforo en este momento.',
  },
};
const PILL = {
  ok: [S.pillOpen, S.pillOpenText],
  medium: [S.pillNeutral, S.pillNeutralText],
  full: [S.pillClosed, S.pillClosedText],
  neutral: [S.pillNeutral, S.pillNeutralText],
};
const AFORO_PILL = { ...PILL, medium: [S.pillMedium, S.pillMediumText] };

export default function CustomerHomeScreen({ go, back, params }) {
  const { accessToken } = useAuth();
  const insets = useSafeInsets();
  const branchState = useCustomerBranches(accessToken, params?.branchId);
  const { branches, branchId: selectedBranchId, loadingBranches, branchError } = branchState;
  const [aforoResult, setAforo] = useState(null);
  const aforo = aforoResult?.branchId === selectedBranchId ? aforoResult.data : null;
  const [loadingAforo, setLoadingAforo] = useState(false);
  const [aforoError, setAforoError] = useState('');
  const aforoController = useRef(null);
  const loadAforo = useCallback(() => aforoController.current?.refresh(), []);

  useEffect(() => {
    if (!accessToken || !selectedBranchId) return;
    let active = true;
    const poller = createAforoPoller({
      load: () => getCustomerHome(accessToken, selectedBranchId),
      onChange: state => {
        setAforo({ branchId: selectedBranchId, data: state.data });
        setLoadingAforo(state.loading);
        setAforoError(state.error);
      },
    });
    aforoController.current = poller;
    Promise.resolve().then(() => {
      if (active) poller.setActive(AppState.currentState == null || AppState.currentState === 'active');
    });
    const subscription = AppState.addEventListener('change', state => poller.setActive(state === 'active'));
    return () => {
      active = false;
      aforoController.current = null;
      subscription.remove();
      poller.stop();
    };
  }, [selectedBranchId, accessToken]);

  const selectedBranch = branches.find((branch) => branch.id === selectedBranchId) || branches[0] || null;
  const activeStore = aforo ? { ...selectedBranch, ...aforo } : selectedBranch;
  const opening = branchOpeningStatus(activeStore, { loading: loadingBranches, error: branchError });
  const [pillStyle, pillText] = PILL[opening.tone] || PILL.neutral;
  const hours = activeStore?.opening_time && activeStore?.closing_time
    ? `${formatOperatingDays(activeStore.operating_days)} · ${activeStore.opening_time} - ${activeStore.closing_time}`
    : null;
  const scheduleText = hours && opening.tone !== 'closed' ? hours : opening.detail;

  // El nivel y la vigencia siguen siendo los que calcula el servidor; aquí solo
  // se elige la presentación. Sin lectura vigente no se muestra ningún número.
  const levelKey = (aforo && aforo.status === 'ok' && aforo.occupancy_level)
    ? aforo.occupancy_level
    : 'no_data';
  const view = AFORO[levelKey] || AFORO.no_data;
  const [badgeStyle, badgeText] = AFORO_PILL[view.tone] || AFORO_PILL.neutral;
  const hasCount = Boolean(aforo && aforo.status === 'ok' && aforo.occupancy !== null && aforo.occupancy !== undefined);

  return <View style={S.page}>
    <ScrollView style={S.scroll} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[S.content, { paddingBottom: 24 + insets.bottom }]}>
      <View style={S.header}>
        <Image source={loginLogo} accessibilityLabel="SelfIQ" resizeMode="contain" style={S.logo} />
      </View>

      <View style={S.storeCard}>
        <View style={S.storeTop}>
          <BranchSelector appearance="home" {...branchState} />
          <View style={[S.pill, pillStyle]}><Text style={[S.pillText, pillText]}>{opening.label}</Text></View>
        </View>
        <Text style={S.storeDetail}>{scheduleText}</Text>
        {selectedBranch?.address ? <Text style={S.storeMeta}>{selectedBranch.address}</Text> : null}
        {activeStore?.business_category ? <Text style={S.storeMeta}>{activeStore.business_category}</Text> : null}
      </View>

      <View>
        <Text accessibilityRole="header" style={S.section}>Aforo en el local</Text>
        <View style={S.card}>
          <View style={S.aforoTop}>
            <Text style={S.aforoTitle}>{view.title}</Text>
            <View style={[S.aforoBadge, badgeStyle]}><Text style={[S.aforoBadgeText, badgeText]}>{view.badge}</Text></View>
          </View>
          {aforoError ? <View style={S.notice}>
            <Text style={S.noticeText}>No pudimos consultar el aforo de esta tienda.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Reintentar aforo" onPress={loadAforo}
              style={({ pressed }) => [S.refresh, pressed && S.pressed]}><Text style={S.refreshText}>Reintentar</Text></Pressable>
          </View> : loadingAforo ? <View style={S.center}>
            <ActivityIndicator size="small" color={C.primary} />
            <Text style={S.note}>Actualizando aforo…</Text>
          </View> : !selectedBranch ? <Text style={S.note}>Elige una tienda para ver su aforo.</Text> : <>
            <Text style={S.aforoDesc}>{view.desc}</Text>
            {hasCount ? <View>
              <Text style={S.metric}>{aforo.occupancy}</Text>
              <Text style={S.metricLabel}>{aforo.max_capacity_people
                ? `Personas estimadas (capacidad: ${aforo.max_capacity_people})`
                : 'Personas estimadas en tienda'}</Text>
            </View> : <View style={S.missing}>
              <NoReading color={C.secondary} size={24} />
              <Text style={S.note}>Sin información reciente</Text>
            </View>}
            {typeof aforo?.age_seconds === 'number' ? <Text style={S.note}>
              {aforo.status === 'stale'
                ? `Lectura previa (hace ${aforo.age_seconds} s) · Esperando actualización`
                : `Actualizado hace ${aforo.age_seconds} s`}
            </Text> : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Actualizar aforo"
              onPress={loadAforo} style={({ pressed }) => [S.refresh, pressed && S.pressed]}>
              <Text style={S.refreshText}>Actualizar aforo</Text>
            </Pressable>
          </>}
        </View>
      </View>

      <CustomerInboxLink onPress={() => go('notifications', null, { branchId: selectedBranchId })} />
      <View>
        <Text accessibilityRole="header" style={S.section}>¿Qué deseas hacer?</Text>
        <View style={S.quickCard}>
          <Pressable accessibilityRole="button" accessibilityLabel="Buscar productos" onPress={() => go('search', { branchId: selectedBranchId })}
            style={({ pressed }) => [S.quickRow, pressed && S.pressed]}>
            <View style={{ flex: 1 }}><Text style={S.quickText}>Buscar productos</Text>
              <Text style={S.quickDetail}>Consulta disponibilidad en repisa</Text></View>
            <ArrowUpRight />
          </Pressable>
          <View style={S.divider} />
          <Pressable accessibilityRole="button" accessibilityLabel="Estantes y ubicaciones" onPress={() => go('map', { branchId: selectedBranchId })}
            style={({ pressed }) => [S.quickRow, pressed && S.pressed]}>
            <View style={{ flex: 1 }}><Text style={S.quickText}>Estantes y ubicaciones</Text>
              <Text style={S.quickDetail}>Ubica pasillos y repisas de la tienda</Text></View>
            <ArrowUpRight />
          </Pressable>
        </View>
      </View>
    </ScrollView>
    <ClientBottomNav go={go} active="home" />
  </View>;
}
