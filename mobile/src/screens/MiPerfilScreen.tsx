import React, { useCallback, useEffect, useReducer } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Alert, TextInput } from 'react-native';
import OpacityPressable from '../components/OpacityPressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { shiftApi, type ShiftReservation } from '../services/shift.service';
import { repartidorNombreCompleto } from '../types/repartidor';
import api from '../services/api.service';
import { formatBookingSlot, upcomingShiftBookings } from '../utils/shift-summary';
import { getCachedQuery } from '../services/query-cache';
import { riderUi } from '../theme/rider-ui';
import ProfileHero from '../components/ProfileHero';
import RiderFormSheet, {
  RiderFormField,
  RiderFormSheetFooter,
} from '../components/RiderFormSheet';
import { riderFormInputStyle } from '../components/rider-form-field-styles';
import {
  initialMiPerfilScreenState,
  miPerfilScreenReducer,
} from './mi-perfil-screen-state';

type Props = {
  onBack: () => void;
};

function SectionDivider() {
  return <View style={styles.divider} />;
}

function ProfileRow({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <MaterialCommunityIcons name={icon} size={18} color={riderUi.accent} />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value || '—'}</Text>
      </View>
    </View>
  );
}

function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <OpacityPressable onPress={onAction} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Text style={styles.sectionAction}>{actionLabel}</Text>
      </OpacityPressable>
    </View>
  );
}

export default function MiPerfilScreen({ onBack }: Props) {
  const router = useRouter();
  const { repartidor, recargarRepartidor, cerrarSesion } = useAuth();
  const poolId = repartidor?.pool_id;
  const [state, dispatch] = useReducer(miPerfilScreenReducer, {
    ...initialMiPerfilScreenState,
    loading: !!poolId,
  });
  const {
    bookings,
    loading,
    cbu,
    alias,
    editModal,
    payoutModal,
    editPhone,
    editLicensePlate,
    editCbu,
    editAlias,
    savingEdit,
    savingPayout,
  } = state;
  const franjas = upcomingShiftBookings(bookings);
  const displayName = repartidor ? repartidorNombreCompleto(repartidor) : 'Repartidor';

  const load = useCallback(async (opts?: { force?: boolean }) => {
    if (!poolId) {
      dispatch({ type: 'set_loading', loading: false });
      return;
    }
    const cachedShifts = getCachedQuery<ShiftReservation[]>('shift-reservations');
    if (!opts?.force) {
      if (cachedShifts) dispatch({ type: 'set_bookings', bookings: cachedShifts });
      dispatch({ type: 'set_loading', loading: !cachedShifts });
    } else {
      dispatch({ type: 'set_loading', loading: true });
    }
    try {
      const shifts = await shiftApi.myReservations({ force: opts?.force });
      dispatch({ type: 'set_bookings', bookings: shifts });
    } catch (e) {
      if (!cachedShifts) {
        Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo cargar el perfil');
      }
    } finally {
      dispatch({ type: 'set_loading', loading: false });
    }
  }, [poolId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    dispatch({
      type: 'hydrate_payout',
      cbu: repartidor?.payout_cbu ?? '',
      alias: repartidor?.payout_alias ?? '',
    });
  }, [repartidor?.payout_cbu, repartidor?.payout_alias]);

  const openEditModal = () => {
    dispatch({
      type: 'open_edit_modal',
      phone: repartidor?.phone ?? '',
      licensePlate: repartidor?.license_plate ?? '',
    });
  };

  const openPayoutModal = () => {
    dispatch({ type: 'open_payout_modal', cbu, alias });
  };

  const guardarEdicion = async () => {
    if (!repartidor) return;
    dispatch({ type: 'set_saving_edit', saving: true });
    try {
      await api.put(`/riders/${repartidor.id}`, {
        first_name: repartidor.first_name,
        surname: repartidor.surname,
        email: repartidor.email,
        phone: editPhone.trim(),
        identification: repartidor.identification,
        type: repartidor.type,
        license_plate: editLicensePlate.trim(),
        active: repartidor.active,
        latitude: repartidor.latitude,
        longitude: repartidor.longitude,
        pool_id: repartidor.pool_id ?? undefined,
        payout_cbu: repartidor.payout_cbu ?? undefined,
        payout_alias: repartidor.payout_alias ?? undefined,
      });
      dispatch({ type: 'close_edit_modal' });
      Alert.alert('Guardado', 'Tu perfil fue actualizado.');
      await recargarRepartidor();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      dispatch({ type: 'set_saving_edit', saving: false });
    }
  };

  const guardarCobro = async () => {
    const normalizedCbu = editCbu.replace(/\s+/g, '');
    if (!/^\d{22}$/.test(normalizedCbu)) {
      Alert.alert('CBU inválido', 'El CBU debe tener 22 dígitos.');
      return;
    }
    dispatch({ type: 'set_saving_payout', saving: true });
    try {
      await api.patch('/riders/me/payout-details', {
        payout_cbu: normalizedCbu,
        payout_alias: editAlias.trim() || null,
      });
      dispatch({ type: 'close_payout_modal' });
      Alert.alert('Guardado', 'Tus datos de cobro fueron actualizados.');
      dispatch({ type: 'set_saved_payout', cbu: normalizedCbu, alias: editAlias.trim() });
      await recargarRepartidor();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      dispatch({ type: 'set_saving_payout', saving: false });
    }
  };

  const handleCerrarSesion = () => {
    Alert.alert('Cerrar sesión', '¿Querés salir de tu cuenta?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: () => void cerrarSesion() },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <OpacityPressable style={styles.backBtn} onPress={onBack}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={riderUi.accent} />
          <Text style={styles.backText}>Volver</Text>
        </OpacityPressable>
        <Text style={styles.pageTitle}>Mi perfil</Text>

        {loading ? (
          <ActivityIndicator size="large" color={riderUi.accent} style={styles.loader} />
        ) : (
          <>
            <View style={styles.unifiedCard}>
              <ProfileHero
                displayName={displayName}
                email={repartidor?.email ?? '—'}
                vehicleType={repartidor?.type ?? null}
              />

              <SectionDivider />

              <SectionHeader title="Datos personales" actionLabel="Editar" onAction={openEditModal} />
              {repartidor ? (
                <View style={styles.rows}>
                  <ProfileRow label="Teléfono" value={repartidor.phone} icon="phone" />
                  <ProfileRow label="Patente" value={repartidor.license_plate} icon="card-text-outline" />
                  <ProfileRow
                    label="Identificación"
                    value={repartidor.identification}
                    icon="card-account-details-outline"
                  />
                </View>
              ) : null}

              <SectionDivider />
              <SectionHeader title="Datos de cobro" actionLabel="Editar CBU" onAction={openPayoutModal} />
              <Text style={styles.hint}>
                Estos datos se usan para transferirte honorarios por fuera de la app.
              </Text>
              <View style={styles.rows}>
                <ProfileRow label="Tu CBU" value={cbu || 'Sin cargar'} icon="bank" />
                <ProfileRow label="Alias" value={alias || '—'} icon="at" />
              </View>

              {poolId ? (
                <>
                  <SectionDivider />
                  <SectionHeader
                    title="Franjas horarias"
                    actionLabel="Gestionar"
                    onAction={() => router.push('/mis-turnos')}
                  />
                  {franjas.length === 0 ? (
                    <Text style={styles.hint}>No tenés turnos reservados próximos.</Text>
                  ) : (
                    <View style={styles.shiftList}>
                      {franjas.map((b) => (
                        <View key={b.id} style={styles.shiftChip}>
                          <MaterialCommunityIcons name="clock-outline" size={16} color={riderUi.accent} />
                          <Text style={styles.shiftChipText}>
                            {formatBookingSlot(b)}
                            {b.slot_label ? ` · ${b.slot_label}` : ''}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                </>
              ) : (
                <>
                  <SectionDivider />
                  <Text style={styles.hint}>Unite a un pool para ver y reservar franjas.</Text>
                </>
              )}
            </View>

            <OpacityPressable style={styles.logoutBtn} onPress={handleCerrarSesion}>
              <MaterialCommunityIcons name="logout" size={18} color={riderUi.danger} />
              <Text style={styles.logoutText}>Cerrar sesión</Text>
            </OpacityPressable>
          </>
        )}
      </ScrollView>

      <RiderFormSheet
        visible={editModal}
        onClose={() => dispatch({ type: 'close_edit_modal' })}
        title="Editar perfil"
        subtitle="Actualizá teléfono y patente. Nombre y email los gestiona el administrador."
        icon="account-edit-outline"
        footer={
          <RiderFormSheetFooter
            primaryLabel="Guardar cambios"
            onPrimary={() => void guardarEdicion()}
            primaryDisabled={savingEdit}
            primaryLoading={savingEdit}
            onSecondary={() => dispatch({ type: 'close_edit_modal' })}
            secondaryDisabled={savingEdit}
          />
        }
      >
        <RiderFormField label="Teléfono" hint="Incluí código de área si aplica.">
          <TextInput
            style={riderFormInputStyle()}
            value={editPhone}
            onChangeText={(value) => dispatch({ type: 'set_edit_phone', value })}
            keyboardType="phone-pad"
            placeholder="Ej. 11 2345 6789"
            placeholderTextColor={riderUi.inkSoft}
          />
        </RiderFormField>
        <RiderFormField label="Patente" hint="Requerida para moto y auto.">
          <TextInput
            style={riderFormInputStyle()}
            value={editLicensePlate}
            onChangeText={(value) => dispatch({ type: 'set_edit_license_plate', value })}
            placeholder="Ej. AB 123 CD"
            placeholderTextColor={riderUi.inkSoft}
            autoCapitalize="characters"
          />
        </RiderFormField>
      </RiderFormSheet>

      <RiderFormSheet
        visible={payoutModal}
        onClose={() => dispatch({ type: 'close_payout_modal' })}
        title="Datos de cobro"
        subtitle="El administrador del pool usa estos datos para transferirte honorarios."
        icon="bank-outline"
        footer={
          <RiderFormSheetFooter
            primaryLabel="Guardar datos"
            onPrimary={() => void guardarCobro()}
            primaryDisabled={savingPayout}
            primaryLoading={savingPayout}
            onSecondary={() => dispatch({ type: 'close_payout_modal' })}
            secondaryDisabled={savingPayout}
          />
        }
      >
        <RiderFormField label="Tu CBU" hint="22 dígitos, sin espacios.">
          <TextInput
            style={riderFormInputStyle()}
            value={editCbu}
            onChangeText={(value) => dispatch({ type: 'set_edit_cbu', value })}
            keyboardType="number-pad"
            placeholder="0000000000000000000000"
            placeholderTextColor={riderUi.inkSoft}
            maxLength={22}
          />
        </RiderFormField>
        <RiderFormField label="Alias (opcional)" hint="Si preferís cobrar por alias en lugar de CBU.">
          <TextInput
            style={riderFormInputStyle()}
            value={editAlias}
            onChangeText={(value) => dispatch({ type: 'set_edit_alias', value })}
            placeholder="mi.alias.mp"
            placeholderTextColor={riderUi.inkSoft}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </RiderFormField>
      </RiderFormSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: riderUi.bg },
  scroll: { padding: 16, paddingBottom: 36 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  backText: { color: riderUi.accent, fontSize: 15, fontWeight: '600' },
  pageTitle: { fontSize: 26, fontWeight: '800', color: riderUi.ink, marginBottom: 16 },
  loader: { marginTop: 40 },
  unifiedCard: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 18,
    ...riderUi.shadow,
  },
  divider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: riderUi.ink },
  sectionAction: { color: riderUi.accent, fontSize: 14, fontWeight: '700' },
  rows: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: riderUi.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1 },
  rowLabel: { fontSize: 12, color: riderUi.inkSoft, fontWeight: '600' },
  rowValue: { fontSize: 15, color: riderUi.ink, marginTop: 2, fontWeight: '500' },
  hint: { fontSize: 14, color: riderUi.inkMuted, lineHeight: 20 },
  shiftList: { gap: 8 },
  shiftChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  shiftChipText: { flex: 1, fontSize: 13, color: riderUi.ink, fontWeight: '500' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 20,
    paddingVertical: 14,
    borderRadius: riderUi.radiusSm,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  logoutText: { color: riderUi.danger, fontSize: 15, fontWeight: '700' },
});
