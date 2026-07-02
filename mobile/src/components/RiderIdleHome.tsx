import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { PedidoResponse } from '../types/pedido';
import type { RepartidorResponse } from '../types/repartidor';
import type { PoolJoinRequest } from '../types/pool-discovery';
import { riderUi } from '../theme/rider-ui';

type Props = {
  repartidor: RepartidorResponse | null;
  enPool: boolean;
  connected: boolean;
  turnosHint: string;
  pendientes: PedidoResponse[];
  activeJoinRequest?: PoolJoinRequest | null;
  homeBlocks: React.ReactNode;
  activityPanel: React.ReactNode;
  header: React.ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
};

type StepItem = {
  key: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  subtitle: string;
  actionLabel?: string;
  onPress?: () => void;
};

function StatusChip({
  icon,
  label,
  tone,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  tone: 'ok' | 'warn' | 'muted';
}) {
  const bg =
    tone === 'ok' ? '#d1fae5' : tone === 'warn' ? '#fef3c7' : '#f1f5f9';
  const fg =
    tone === 'ok' ? riderUi.success : tone === 'warn' ? '#b45309' : riderUi.inkMuted;
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <MaterialCommunityIcons name={icon} size={14} color={fg} />
      <Text style={[styles.chipText, { color: fg }]}>{label}</Text>
    </View>
  );
}

function StepRow({ step, index }: { step: StepItem; index: number }) {
  const content = (
    <>
      <View style={styles.stepIndex}>
        <Text style={styles.stepIndexText}>{index + 1}</Text>
      </View>
      <View style={styles.stepIcon}>
        <MaterialCommunityIcons name={step.icon} size={20} color={riderUi.accent} />
      </View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle}>{step.title}</Text>
        <Text style={styles.stepSub}>{step.subtitle}</Text>
      </View>
      {step.actionLabel ? <Text style={styles.stepAction}>{step.actionLabel}</Text> : null}
    </>
  );

  if (step.onPress) {
    return (
      <OpacityPressable style={styles.stepRow} onPress={step.onPress} activeOpacity={0.85}>
        {content}
      </OpacityPressable>
    );
  }

  return <View style={styles.stepRow}>{content}</View>;
}

export default function RiderIdleHome({
  repartidor,
  enPool,
  connected,
  turnosHint,
  pendientes,
  activeJoinRequest,
  homeBlocks,
  activityPanel,
  header,
  refreshing,
  onRefresh,
}: Props) {
  const router = useRouter();
  const enTurno = turnosHint.startsWith('En turno');
  const pendientesCount = pendientes.length;

  const refreshControl = useMemo(
    () => (
      <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={riderUi.accent} />
    ),
    [refreshing, onRefresh],
  );

  const poolSteps: StepItem[] = enTurno
    ? [
        {
          key: 'wait',
          icon: 'clock-outline',
          title: 'Esperá la asignación',
          subtitle: 'Con el turno iniciado, el pool te asigna pedidos automáticamente.',
          actionLabel: 'Ver turno',
          onPress: () => router.push('/mis-turnos'),
        },
        {
          key: 'refresh',
          icon: 'refresh',
          title: 'Actualizá la lista',
          subtitle: 'Deslizá hacia abajo o tocá refrescar si tardó en aparecer un pedido.',
          actionLabel: 'Refrescar',
          onPress: onRefresh,
        },
      ]
    : [
        {
          key: 'shift',
          icon: 'calendar-clock',
          title: 'Reservá o iniciá un turno',
          subtitle: turnosHint || 'Sin turno activo ahora. Gestioná tus franjas horarias.',
          actionLabel: 'Turnos',
          onPress: () => router.push('/mis-turnos'),
        },
        {
          key: 'zone',
          icon: 'map-marker-radius',
          title: 'Iniciá turno en la zona del pool',
          subtitle: 'El check-in habilita que te lleguen pedidos del pool.',
          actionLabel: 'Ir',
          onPress: () => router.push('/mis-turnos'),
        },
        {
          key: 'wait',
          icon: 'package-variant',
          title: 'Mantenete disponible',
          subtitle: 'Cuando haya pedidos listos, vas a ver el mapa y la ruta acá.',
          actionLabel: 'Mi pool',
          onPress: () => router.push('/mi-pool'),
        },
      ];

  const noPoolSteps: StepItem[] = [
    ...(activeJoinRequest?.status === 'ACCEPTED'
      ? [
          {
            key: 'complete-join',
            icon: 'calendar-check' as const,
            title: 'Elegí tus turnos',
            subtitle: `Tu ingreso a ${activeJoinRequest.pool_name} fue aprobado. Completá el alta eligiendo franjas horarias.`,
            actionLabel: 'Completar',
            onPress: () =>
              router.push(
                `/completar-ingreso-pool?poolId=${activeJoinRequest.pool_id}&requestId=${activeJoinRequest.id}`
              ),
          },
        ]
      : []),
    {
      key: 'explore',
      icon: 'map-search',
      title: 'Explorá pools cercanos',
      subtitle: 'Encontrá una cooperativa que opere en tu zona.',
      actionLabel: 'Explorar',
      onPress: () => router.push('/explorar-pools'),
    },
    {
      key: 'invite',
      icon: 'link-variant',
      title: 'Unite con invitación',
      subtitle: 'Si tenés link del administrador, pegalo en el formulario más abajo.',
    },
  ];

  const heroTitle =
    pendientesCount > 0
      ? `${pendientesCount} ${pendientesCount === 1 ? 'pedido' : 'pedidos'} en preparación`
      : 'Sin pedidos activos';
  const heroSub =
    pendientesCount > 0
      ? 'El pool los asignará cuando inicies tu turno y estén listos para retiro.'
      : enPool
        ? enTurno
          ? 'Tu turno está activo. Los pedidos aparecerán acá en cuanto te asignen uno.'
          : 'Reservá un turno e iniciá check-in para empezar a recibir asignaciones.'
        : activeJoinRequest?.status === 'ACCEPTED'
          ? `Te aprobaron en ${activeJoinRequest.pool_name}. Elegí tus turnos para terminar de unirte al pool.`
          : activeJoinRequest?.status === 'PENDING'
            ? `Tu solicitud a ${activeJoinRequest.pool_name} está pendiente de aprobación.`
            : 'Unite a un pool para operar y recibir pedidos de entrega.';

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={refreshControl}
    >
      {header}

      <View style={styles.homeSection}>{homeBlocks}</View>

      <View style={styles.heroCard}>
        <View style={styles.heroIconWrap}>
          <MaterialCommunityIcons
            name={pendientesCount > 0 ? 'progress-clock' : 'moped'}
            size={36}
            color={riderUi.accent}
          />
        </View>
        <Text style={styles.heroTitle}>{heroTitle}</Text>
        <Text style={styles.heroSub}>{heroSub}</Text>

        <View style={styles.chipRow}>
          <StatusChip
            icon={connected ? 'wifi' : 'wifi-off'}
            label={connected ? 'En línea' : 'Sin conexión'}
            tone={connected ? 'ok' : 'warn'}
          />
          <StatusChip
            icon={enPool ? 'office-building' : 'office-building-outline'}
            label={enPool ? 'En pool' : 'Sin pool'}
            tone={enPool ? 'ok' : 'muted'}
          />
          {enPool && turnosHint ? (
            <StatusChip
              icon={enTurno ? 'play-circle' : 'calendar-outline'}
              label={enTurno ? 'Turno activo' : 'Sin check-in'}
              tone={enTurno ? 'ok' : 'warn'}
            />
          ) : null}
        </View>
      </View>

      {activityPanel}

      <View style={styles.quickGrid}>
        <OpacityPressable style={styles.quickTile} onPress={() => router.push('/mi-perfil')}>
          <MaterialCommunityIcons name="account-circle-outline" size={22} color={riderUi.accent} />
          <Text style={styles.quickLabel}>Mi perfil</Text>
        </OpacityPressable>
        <OpacityPressable
          style={styles.quickTile}
          onPress={() => router.push(enPool ? '/mi-pool' : '/explorar-pools')}
        >
          <MaterialCommunityIcons name="office-building-outline" size={22} color={riderUi.accent} />
          <Text style={styles.quickLabel}>{enPool ? 'Mi pool' : 'Buscar pool'}</Text>
        </OpacityPressable>
        {enPool ? (
          <OpacityPressable style={styles.quickTile} onPress={() => router.push('/mis-turnos')}>
            <MaterialCommunityIcons name="calendar-clock" size={22} color={riderUi.accent} />
            <Text style={styles.quickLabel}>Turnos</Text>
          </OpacityPressable>
        ) : null}
        <OpacityPressable style={styles.quickTile} onPress={onRefresh}>
          <MaterialCommunityIcons name="refresh" size={22} color={riderUi.accent} />
          <Text style={styles.quickLabel}>Refrescar</Text>
        </OpacityPressable>
      </View>

      <View style={styles.stepsCard}>
        <Text style={styles.stepsTitle}>
          {enPool ? 'Qué hacer ahora' : activeJoinRequest?.status === 'ACCEPTED' ? 'Completá tu ingreso' : 'Cómo empezar'}
        </Text>
        {(enPool ? poolSteps : noPoolSteps).map((step, i) => (
          <StepRow key={step.key} step={step} index={i} />
        ))}
      </View>

      {pendientesCount > 0 ? (
        <View style={styles.pendingSection}>
          <View style={styles.pendingHeader}>
            <Text style={styles.pendingTitle}>En preparación</Text>
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingBadgeText}>{pendientesCount}</Text>
            </View>
          </View>
          <Text style={styles.pendingHint}>
            Solo lectura. Se asignan automáticamente con turno iniciado.
          </Text>
          {pendientes.map((p) => (
            <View key={p.id} style={styles.pendingCard}>
              <MaterialCommunityIcons name="store-outline" size={18} color={riderUi.inkMuted} />
              <View style={styles.pendingCardBody}>
                <Text style={styles.pendingCardTitle}>#{p.id} · {p.business.name}</Text>
                <Text style={styles.pendingCardSub} numberOfLines={1}>
                  {p.destination_address || 'Sin dirección'}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {repartidor ? (
        <Text style={styles.footerNote}>
          Hola {repartidor.first_name}, cuando tengas un pedido activo vas a ver el mapa de ruta acá.
        </Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  homeSection: { paddingHorizontal: 16, gap: 0 },
  heroCard: {
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 22,
    alignItems: 'center',
    ...riderUi.shadow,
  },
  heroIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: riderUi.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: riderUi.ink,
    textAlign: 'center',
  },
  heroSub: {
    fontSize: 14,
    color: riderUi.inkMuted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 21,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 14,
  },
  quickTile: {
    width: '47%',
    flexGrow: 1,
    minWidth: '46%',
    backgroundColor: riderUi.surface,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...riderUi.shadow,
  },
  quickLabel: { fontSize: 13, fontWeight: '700', color: riderUi.ink },
  stepsCard: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 16,
    ...riderUi.shadow,
  },
  stepsTitle: { fontSize: 15, fontWeight: '800', color: riderUi.ink, marginBottom: 10 },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  stepIndex: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIndexText: { fontSize: 11, fontWeight: '800', color: riderUi.inkMuted },
  stepIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: riderUi.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBody: { flex: 1 },
  stepTitle: { fontSize: 14, fontWeight: '700', color: riderUi.ink },
  stepSub: { fontSize: 12, color: riderUi.inkMuted, marginTop: 2, lineHeight: 17 },
  stepAction: { fontSize: 12, fontWeight: '800', color: riderUi.accent },
  pendingSection: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 16,
    borderWidth: 1,
    borderColor: '#fde68a',
    ...riderUi.shadow,
  },
  pendingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  pendingTitle: { fontSize: 15, fontWeight: '800', color: '#92400e' },
  pendingBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  pendingBadgeText: { fontSize: 12, fontWeight: '800', color: '#b45309' },
  pendingHint: { fontSize: 12, color: riderUi.inkMuted, marginBottom: 10, lineHeight: 17 },
  pendingCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#fef3c7',
  },
  pendingCardBody: { flex: 1 },
  pendingCardTitle: { fontSize: 13, fontWeight: '700', color: riderUi.ink },
  pendingCardSub: { fontSize: 12, color: riderUi.inkMuted, marginTop: 2 },
  footerNote: {
    marginHorizontal: 24,
    marginTop: 16,
    fontSize: 12,
    color: riderUi.inkSoft,
    textAlign: 'center',
    lineHeight: 18,
  },
});
