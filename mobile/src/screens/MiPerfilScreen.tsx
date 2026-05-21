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
import { useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { poolApi } from '../services/pool.service';
import { shiftApi, ShiftReservation } from '../services/shift.service';
import { repartidorNombreCompleto } from '../types/repartidor';
import api from '../services/api.service';
import { formatBookingSlot, upcomingShiftBookings } from '../utils/shift-summary';
import { getCachedQuery } from '../services/query-cache';
import type { PayoutInfo } from '../services/pool.service';

type Props = {
  onBack: () => void;
};

const VEHICLE_LABELS: Record<string, string> = {
  BIKE: 'Bicicleta',
  MOTORCYCLE: 'Moto',
  CAR: 'Auto',
};

function StaticRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.staticRow}>
      <Text style={styles.staticLabel}>{label}</Text>
      <Text style={styles.staticValue}>{value || '—'}</Text>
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
        available: repartidor.available,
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
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.link}>← Volver</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Mi perfil</Text>

        {loading ? (
          <ActivityIndicator size="large" color="#667eea" style={styles.loader} />
        ) : (
          <>
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.sectionTitle}>Datos personales</Text>
                <TouchableOpacity onPress={openEditModal}>
                  <Text style={styles.linkInline}>Editar perfil</Text>
                </TouchableOpacity>
              </View>
              {repartidor ? (
                <>
                  <StaticRow label="Nombre" value={repartidorNombreCompleto(repartidor)} />
                  <StaticRow label="Email" value={repartidor.email} />
                  <StaticRow label="Teléfono" value={repartidor.phone} />
                  <StaticRow
                    label="Vehículo"
                    value={VEHICLE_LABELS[repartidor.type] ?? repartidor.type}
                  />
                  <StaticRow label="Patente" value={repartidor.license_plate} />
                </>
              ) : null}
            </View>

            {poolId ? (
              <>
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.sectionTitle}>Franjas horarias</Text>
                    <TouchableOpacity onPress={() => router.push('/mis-turnos')}>
                      <Text style={styles.linkInline}>Gestionar turnos</Text>
                    </TouchableOpacity>
                  </View>
                  {franjas.length === 0 ? (
                    <Text style={styles.hint}>No tenés turnos reservados próximos.</Text>
                  ) : (
                    franjas.map((b) => (
                      <Text key={b.id} style={styles.franjaItem}>
                        {formatBookingSlot(b)}
                        {b.slot_label ? ` · ${b.slot_label}` : ''}
                      </Text>
                    ))
                  )}
                </View>

                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.sectionTitle}>Datos de cobro</Text>
                    <TouchableOpacity onPress={openPayoutModal}>
                      <Text style={styles.linkInline}>Editar CBU/alias</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.hint}>
                    El admin del pool te paga honorarios por fuera de la app.
                  </Text>
                  <StaticRow label="Tu CBU" value={cbu || 'Sin cargar'} />
                  <StaticRow label="Alias" value={alias || '—'} />
                </View>
              </>
            ) : (
              <Text style={styles.hint}>Unite a un pool para ver franjas y datos de cobro.</Text>
            )}

            <TouchableOpacity style={styles.logoutBtn} onPress={handleCerrarSesion}>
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
  safe: { flex: 1, backgroundColor: '#f5f5f5' },
  scroll: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700', marginTop: 8 },
  hint: { fontSize: 14, color: '#555' },
  link: { color: '#667eea', fontSize: 15, marginBottom: 4 },
  linkInline: { color: '#667eea', fontSize: 14, fontWeight: '600' },
  loader: { marginTop: 24 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginTop: 4,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionTitle: { fontSize: 16, fontWeight: '600' },
  staticRow: { marginTop: 10 },
  staticLabel: { fontSize: 12, color: '#888', fontWeight: '500' },
  staticValue: { fontSize: 15, color: '#222', marginTop: 2 },
  franjaItem: { fontSize: 14, color: '#333', marginTop: 8 },
  label: { fontSize: 14, fontWeight: '600', marginTop: 8 },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 10, marginTop: 4 },
  btn: {
    backgroundColor: '#667eea',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  btnText: { color: '#fff', fontWeight: '600' },
  btnGhost: { padding: 12, alignItems: 'center', marginTop: 4 },
  btnGhostText: { color: '#667eea', fontWeight: '600' },
  logoutBtn: {
    marginTop: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  logoutText: { color: '#c62828', fontSize: 15, fontWeight: '600' },
  modalSafe: { flex: 1, padding: 16, backgroundColor: '#fff' },
  modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 12 },
  modalScroll: { flex: 1, marginBottom: 12 },
});
