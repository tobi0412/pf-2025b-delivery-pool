import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { poolApi } from '../services/pool.service';
import { shiftApi, ShiftReservation } from '../services/shift.service';
import { repartidorNombreCompleto } from '../types/repartidor';
import api from '../services/api.service';
import { formatBookingSlot, upcomingShiftBookings } from '../utils/shift-summary';
import { getCachedQuery } from '../services/query-cache';
import { riderUi } from '../theme/rider-ui';
import type { PayoutInfo } from '../services/pool.service';

type Props = {
  onBack: () => void;
};

const VEHICLE_LABELS: Record<string, string> = {
  BIKE: 'Bicicleta',
  MOTORCYCLE: 'Moto',
  CAR: 'Auto',
};

function profileInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
      <TouchableOpacity onPress={onAction} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Text style={styles.sectionAction}>{actionLabel}</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function MiPerfilScreen({ onBack }: Props) {
  const router = useRouter();
  const { repartidor, recargarRepartidor, cerrarSesion } = useAuth();
  const poolId = repartidor?.pool_id;
  const [bookings, setBookings] = useState<ShiftReservation[]>([]);
  const [loading, setLoading] = useState(!!poolId);
  const [cbu, setCbu] = useState('');
  const [alias, setAlias] = useState('');
  const [editModal, setEditModal] = useState(false);
  const [payoutModal, setPayoutModal] = useState(false);
  const [editPhone, setEditPhone] = useState('');
  const [editLicensePlate, setEditLicensePlate] = useState('');
  const [editCbu, setEditCbu] = useState('');
  const [editAlias, setEditAlias] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [savingPayout, setSavingPayout] = useState(false);

  const franjas = upcomingShiftBookings(bookings);
  const displayName = repartidor ? repartidorNombreCompleto(repartidor) : 'Repartidor';

  const load = useCallback(async (opts?: { force?: boolean }) => {
    if (!poolId) {
      setLoading(false);
      return;
    }
    const payoutKey = `pool:${poolId}:payout`;
    const cachedPayout = getCachedQuery<PayoutInfo>(payoutKey);
    const cachedShifts = getCachedQuery<ShiftReservation[]>('shift-reservations');
    if (!opts?.force) {
      if (cachedPayout) {
        setCbu(cachedPayout.my_payout_cbu ?? '');
        setAlias(cachedPayout.my_payout_alias ?? '');
      }
      if (cachedShifts) setBookings(cachedShifts);
      if (cachedPayout || cachedShifts) setLoading(false);
      else setLoading(true);
    } else {
      setLoading(true);
    }
    try {
      const [payout, shifts] = await Promise.all([
        poolApi.payoutInfo(poolId, { force: opts?.force }),
        shiftApi.myReservations({ force: opts?.force }),
      ]);
      setCbu(payout.my_payout_cbu ?? '');
      setAlias(payout.my_payout_alias ?? '');
      setBookings(shifts);
    } catch (e) {
      if (!cachedPayout && !cachedShifts) {
        Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo cargar el perfil');
      }
    } finally {
      setLoading(false);
    }
  }, [poolId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openEditModal = () => {
    setEditPhone(repartidor?.phone ?? '');
    setEditLicensePlate(repartidor?.license_plate ?? '');
    setEditModal(true);
  };

  const openPayoutModal = () => {
    setEditCbu(cbu);
    setEditAlias(alias);
    setPayoutModal(true);
  };

  const guardarEdicion = async () => {
    if (!repartidor) return;
    setSavingEdit(true);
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
      });
      setEditModal(false);
      Alert.alert('Guardado', 'Tu perfil fue actualizado.');
      await recargarRepartidor();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setSavingEdit(false);
    }
  };

  const guardarCobro = async () => {
    if (!poolId) return;
    setSavingPayout(true);
    try {
      await api.patch('/riders/me/payout-details', {
        payout_cbu: editCbu.trim() || null,
        payout_alias: editAlias.trim() || null,
      });
      setPayoutModal(false);
      poolApi.invalidatePoolCache(poolId);
      Alert.alert('Guardado', 'Tus datos de cobro fueron actualizados.');
      await load({ force: true });
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setSavingPayout(false);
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
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={riderUi.accent} />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        <Text style={styles.pageTitle}>Mi perfil</Text>

        {loading ? (
          <ActivityIndicator size="large" color={riderUi.accent} style={styles.loader} />
        ) : (
          <>
            <View style={styles.unifiedCard}>
              <View style={styles.hero}>
                <View style={styles.heroAvatar}>
                  <Text style={styles.heroAvatarText}>{profileInitials(displayName)}</Text>
                </View>
                <View style={styles.heroText}>
                  <Text style={styles.heroName}>{displayName}</Text>
                  <Text style={styles.heroEmail}>{repartidor?.email ?? '—'}</Text>
                  {repartidor ? (
                    <View style={styles.vehiclePill}>
                      <MaterialCommunityIcons
                        name={
                          repartidor.type === 'BIKE'
                            ? 'bike'
                            : repartidor.type === 'MOTORCYCLE'
                              ? 'motorbike'
                              : 'car-side'
                        }
                        size={14}
                        color={riderUi.accent}
                      />
                      <Text style={styles.vehiclePillText}>
                        {VEHICLE_LABELS[repartidor.type] ?? repartidor.type}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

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

                  <SectionDivider />
                  <SectionHeader title="Datos de cobro" actionLabel="Editar CBU" onAction={openPayoutModal} />
                  <Text style={styles.hint}>
                    El admin del pool te paga honorarios por fuera de la app.
                  </Text>
                  <View style={styles.rows}>
                    <ProfileRow label="Tu CBU" value={cbu || 'Sin cargar'} icon="bank" />
                    <ProfileRow label="Alias" value={alias || '—'} icon="at" />
                  </View>
                </>
              ) : (
                <>
                  <SectionDivider />
                  <Text style={styles.hint}>Unite a un pool para ver franjas y datos de cobro.</Text>
                </>
              )}
            </View>

            <TouchableOpacity style={styles.logoutBtn} onPress={handleCerrarSesion}>
              <MaterialCommunityIcons name="logout" size={18} color={riderUi.danger} />
              <Text style={styles.logoutText}>Cerrar sesión</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      <Modal visible={editModal} animationType="slide" onRequestClose={() => setEditModal(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <Text style={styles.modalTitle}>Editar perfil</Text>
          <ScrollView style={styles.modalScroll}>
            <Text style={styles.label}>Teléfono</Text>
            <TextInput
              style={styles.input}
              value={editPhone}
              onChangeText={setEditPhone}
              keyboardType="phone-pad"
            />
            <Text style={styles.label}>Patente</Text>
            <TextInput style={styles.input} value={editLicensePlate} onChangeText={setEditLicensePlate} />
          </ScrollView>
          <TouchableOpacity
            style={styles.btn}
            onPress={() => void guardarEdicion()}
            disabled={savingEdit}
          >
            <Text style={styles.btnText}>{savingEdit ? 'Guardando…' : 'Guardar cambios'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnGhost} onPress={() => setEditModal(false)}>
            <Text style={styles.btnGhostText}>Cancelar</Text>
          </TouchableOpacity>
        </SafeAreaView>
      </Modal>

      <Modal visible={payoutModal} animationType="slide" onRequestClose={() => setPayoutModal(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <Text style={styles.modalTitle}>Editar CBU/alias</Text>
          <ScrollView style={styles.modalScroll}>
            <Text style={styles.label}>Tu CBU</Text>
            <TextInput
              style={styles.input}
              value={editCbu}
              onChangeText={setEditCbu}
              keyboardType="number-pad"
              placeholder="22 dígitos"
            />
            <Text style={styles.label}>Alias (opcional)</Text>
            <TextInput style={styles.input} value={editAlias} onChangeText={setEditAlias} />
          </ScrollView>
          <TouchableOpacity
            style={styles.btn}
            onPress={() => void guardarCobro()}
            disabled={savingPayout}
          >
            <Text style={styles.btnText}>{savingPayout ? 'Guardando…' : 'Guardar cambios'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnGhost} onPress={() => setPayoutModal(false)}>
            <Text style={styles.btnGhostText}>Cancelar</Text>
          </TouchableOpacity>
        </SafeAreaView>
      </Modal>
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
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroAvatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: riderUi.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '800',
  },
  heroText: { flex: 1, gap: 4 },
  heroName: { fontSize: 20, fontWeight: '800', color: riderUi.ink },
  heroEmail: { fontSize: 14, color: riderUi.inkMuted },
  vehiclePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: riderUi.accentSoft,
  },
  vehiclePillText: { fontSize: 12, fontWeight: '600', color: riderUi.accent },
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
  label: { fontSize: 14, fontWeight: '600', marginTop: 8, color: riderUi.ink },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
    fontSize: 15,
    backgroundColor: '#f8fafc',
  },
  btn: {
    backgroundColor: riderUi.accent,
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  btnText: { color: '#fff', fontWeight: '700' },
  btnGhost: { padding: 12, alignItems: 'center', marginTop: 4 },
  btnGhostText: { color: riderUi.accent, fontWeight: '600' },
  modalSafe: { flex: 1, padding: 16, backgroundColor: riderUi.surface },
  modalTitle: { fontSize: 22, fontWeight: '800', marginBottom: 12, color: riderUi.ink },
  modalScroll: { flex: 1, marginBottom: 12 },
});
