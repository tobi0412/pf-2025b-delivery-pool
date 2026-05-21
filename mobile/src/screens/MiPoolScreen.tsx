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
  Switch,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { poolApi, PoolInfo, ComplianceEvent } from '../services/pool.service';
import { repartidorApi } from '../services/repartidor.service';
import { shiftApi, RiderShiftBooking } from '../services/shift.service';
import api from '../services/api.service';

type Props = {
  onBack: () => void;
};

export default function MiPoolScreen({ onBack }: Props) {
  const { repartidor, recargarRepartidor } = useAuth();
  const poolId = repartidor?.pool_id;
  const [pool, setPool] = useState<PoolInfo | null>(null);
  const [bookings, setBookings] = useState<RiderShiftBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [termsModal, setTermsModal] = useState(false);
  const [termsText, setTermsText] = useState<string | null>(null);
  const [termsVersion, setTermsVersion] = useState<string | null>(null);
  const [cbu, setCbu] = useState('');
  const [alias, setAlias] = useState('');
  const [adminCbu, setAdminCbu] = useState<string | null>(null);
  const [savingPayout, setSavingPayout] = useState(false);
  const [compliance, setCompliance] = useState<ComplianceEvent[]>([]);
  const [togglingAvailable, setTogglingAvailable] = useState(false);
  const [phone, setPhone] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const blocked = repartidor?.cash_settlement_blocked === true;
  const activeBooking = bookings.find(
    (b) => b.checked_in_at && !b.checked_out_at && b.status === 'BOOKED'
  );

  const load = useCallback(async () => {
    if (!poolId || !repartidor) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [poolData, payout, shifts, terms, events] = await Promise.all([
        poolApi.get(poolId),
        poolApi.payoutInfo(poolId),
        shiftApi.myBookings(),
        poolApi.terms(poolId).catch(() => null),
        poolApi.myComplianceEvents().catch(() => [] as ComplianceEvent[]),
      ]);
      setPool(poolData);
      if (terms) {
        setTermsVersion(terms.terms_version);
      }
      setCbu(payout.my_payout_cbu ?? '');
      setAlias(payout.my_payout_alias ?? '');
      setAdminCbu(payout.admin_payout_cbu);
      setBookings(shifts);
      setCompliance(events);
      if (repartidor) {
        setPhone(repartidor.phone ?? '');
        setLicensePlate(repartidor.license_plate ?? '');
      }
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo cargar el pool');
    } finally {
      setLoading(false);
    }
  }, [poolId, repartidor]);

  useEffect(() => {
    void load();
  }, [load]);

  const openTerms = async () => {
    if (!poolId) return;
    try {
      const t = await poolApi.terms(poolId);
      setTermsVersion(t.terms_version);
      setTermsText(t.terms_text);
      setTermsModal(true);
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo cargar el reglamento');
    }
  };

  const guardarPayout = async () => {
    setSavingPayout(true);
    try {
      await api.patch('/riders/me/payout-details', {
        payout_cbu: cbu || null,
        payout_alias: alias || null,
      });
      Alert.alert('Guardado', 'Tus datos de cobro fueron actualizados.');
      await load();
      await recargarRepartidor();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setSavingPayout(false);
    }
  };

  const guardarPerfil = async () => {
    if (!repartidor) return;
    setSavingProfile(true);
    try {
      await api.put(`/riders/${repartidor.id}`, {
        first_name: repartidor.first_name,
        surname: repartidor.surname,
        email: repartidor.email,
        phone: phone.trim(),
        identification: repartidor.identification,
        type: repartidor.type,
        license_plate: licensePlate.trim(),
        available: repartidor.available,
        active: repartidor.active,
        latitude: repartidor.latitude,
        longitude: repartidor.longitude,
        pool_id: repartidor.pool_id ?? undefined,
      });
      await recargarRepartidor();
      Alert.alert('Guardado', 'Perfil actualizado.');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo guardar el perfil');
    } finally {
      setSavingProfile(false);
    }
  };

  const onToggleAvailable = async (value: boolean) => {
    if (!repartidor || blocked) return;
    setTogglingAvailable(true);
    try {
      await repartidorApi.patchAvailability(repartidor.id, value);
      await recargarRepartidor();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo actualizar disponibilidad');
    } finally {
      setTogglingAvailable(false);
    }
  };

  if (!poolId) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.title}>Mi pool</Text>
        <Text style={styles.hint}>Unite a un pool con el link de invitación.</Text>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.link}>Volver</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.link}>← Volver</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Mi pool</Text>

        {loading ? (
          <ActivityIndicator size="large" color="#667eea" style={styles.loader} />
        ) : (
          <>
            {blocked && (
              <View style={styles.blockedBanner}>
                <Text style={styles.blockedTitle}>Liquidación de efectivo bloqueada</Text>
                <Text style={styles.blockedText}>
                  No vas a recibir nuevos pedidos hasta regularizar con el administrador del pool.
                </Text>
              </View>
            )}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>{pool?.name ?? `Pool #${poolId}`}</Text>
              {pool?.hourly_rate != null && (
                <Text style={styles.cardSub}>Tarifa cooperativa: ${pool.hourly_rate}/h</Text>
              )}
              {pool?.operation_radius_meters != null && (
                <Text style={styles.cardSub}>
                  Zona operativa: {pool.operation_radius_meters} m desde el centro
                </Text>
              )}
              <TouchableOpacity onPress={() => void openTerms()}>
                <Text style={styles.linkInline}>Ver reglamento ({termsVersion ?? '…'})</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Tu estado operativo</Text>
              <Text style={styles.cardSub}>
                {activeBooking
                  ? 'En turno activo'
                  : 'Sin check-in en un turno ahora'}
              </Text>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Disponible para pedidos</Text>
                <Switch
                  value={repartidor?.available ?? false}
                  onValueChange={(v) => void onToggleAvailable(v)}
                  disabled={togglingAvailable || blocked}
                />
              </View>
              <Text style={styles.hintSmall}>
                El check-in de un turno te marca disponible. Podés pausar manualmente con el switch.
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Perfil</Text>
              <Text style={styles.label}>Teléfono</Text>
              <TextInput style={styles.input} value={phone} onChangeText={setPhone} />
              <Text style={styles.label}>Patente</Text>
              <TextInput style={styles.input} value={licensePlate} onChangeText={setLicensePlate} />
              <TouchableOpacity
                style={styles.btnSecondary}
                onPress={() => void guardarPerfil()}
                disabled={savingProfile}
              >
                <Text style={styles.btnText}>{savingProfile ? 'Guardando…' : 'Guardar perfil'}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Datos de cobro</Text>
              <Text style={styles.hint}>
                El admin del pool te paga honorarios por fuera de la app.
              </Text>
              {adminCbu ? (
                <View style={styles.subCard}>
                  <Text style={styles.cardLabel}>CBU del administrador</Text>
                  <Text style={styles.mono}>{adminCbu}</Text>
                </View>
              ) : null}
              <Text style={styles.label}>Tu CBU</Text>
              <TextInput
                style={styles.input}
                value={cbu}
                onChangeText={setCbu}
                keyboardType="number-pad"
                placeholder="22 dígitos"
              />
              <Text style={styles.label}>Alias (opcional)</Text>
              <TextInput style={styles.input} value={alias} onChangeText={setAlias} />
              <TouchableOpacity
                style={styles.btn}
                onPress={() => void guardarPayout()}
                disabled={savingPayout}
              >
                <Text style={styles.btnText}>{savingPayout ? 'Guardando…' : 'Guardar datos'}</Text>
              </TouchableOpacity>
            </View>

            {compliance.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Avisos</Text>
                <FlatList
                  data={compliance}
                  keyExtractor={(item) => String(item.id)}
                  scrollEnabled={false}
                  renderItem={({ item }) => (
                    <View style={styles.eventRow}>
                      <Text style={styles.eventCode}>{item.code}</Text>
                      <Text style={styles.eventDate}>
                        {new Date(item.occurred_at).toLocaleString('es-AR')}
                      </Text>
                    </View>
                  )}
                />
              </View>
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={termsModal} animationType="slide" onRequestClose={() => setTermsModal(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <Text style={styles.modalTitle}>Reglamento {termsVersion ? `(v${termsVersion})` : ''}</Text>
          <ScrollView style={styles.modalScroll}>
            <Text style={styles.termsBody}>
              {termsText?.trim() || 'Sin texto de reglamento cargado para este pool.'}
            </Text>
          </ScrollView>
          <TouchableOpacity style={styles.btn} onPress={() => setTermsModal(false)}>
            <Text style={styles.btnText}>Cerrar</Text>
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
  hintSmall: { fontSize: 12, color: '#888', marginTop: 6 },
  link: { color: '#667eea', fontSize: 15, marginBottom: 4 },
  linkInline: { color: '#667eea', marginTop: 8, fontSize: 14 },
  loader: { marginTop: 24 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginTop: 4,
  },
  cardTitle: { fontSize: 18, fontWeight: '600' },
  cardSub: { fontSize: 14, color: '#666', marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '600', marginBottom: 6 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  switchLabel: { fontSize: 15, flex: 1, marginRight: 8 },
  blockedBanner: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  blockedTitle: { fontWeight: '700', color: '#b91c1c', fontSize: 15 },
  blockedText: { color: '#991b1b', fontSize: 13, marginTop: 4 },
  subCard: { backgroundColor: '#f3f4f6', padding: 10, borderRadius: 8, marginBottom: 8 },
  cardLabel: { fontSize: 13, fontWeight: '600' },
  mono: { fontFamily: 'monospace', fontSize: 13, marginTop: 4 },
  label: { fontSize: 14, fontWeight: '600', marginTop: 8 },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 10, marginTop: 4 },
  btn: {
    backgroundColor: '#667eea',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  btnSecondary: {
    backgroundColor: '#455a64',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  btnText: { color: '#fff', fontWeight: '600' },
  eventRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  eventCode: { fontWeight: '600', fontSize: 14 },
  eventDate: { fontSize: 12, color: '#888' },
  modalSafe: { flex: 1, padding: 16, backgroundColor: '#fff' },
  modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 12 },
  modalScroll: { flex: 1, marginBottom: 12 },
  termsBody: { fontSize: 15, lineHeight: 22, color: '#333' },
});
