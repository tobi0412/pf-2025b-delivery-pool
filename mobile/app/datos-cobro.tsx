import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import api from '../src/services/api.service';

type PayoutInfo = {
  admin_payout_cbu: string | null;
  admin_payout_alias: string | null;
  my_payout_cbu: string | null;
  my_payout_alias: string | null;
};

export default function DatosCobroScreen() {
  const router = useRouter();
  const { repartidor } = useAuth();
  const poolId = repartidor?.pool_id;
  const [cbu, setCbu] = useState('');
  const [alias, setAlias] = useState('');
  const [adminCbu, setAdminCbu] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!poolId) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get<PayoutInfo>(`/pools/${poolId}/payout-info`);
      setCbu(data.my_payout_cbu ?? '');
      setAlias(data.my_payout_alias ?? '');
      setAdminCbu(data.admin_payout_cbu);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [poolId]);

  useEffect(() => {
    void load();
  }, [load]);

  const guardar = async () => {
    try {
      await api.patch('/riders/me/payout-details', {
        payout_cbu: cbu || null,
        payout_alias: alias || null,
      });
      Alert.alert('Guardado', 'Tus datos de cobro fueron actualizados.');
      await load();
    } catch (e: unknown) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo guardar');
    }
  };

  if (!poolId) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.title}>Datos de cobro</Text>
        <Text style={styles.hint}>Unite a un pool para configurar tu CBU.</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.link}>Volver</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Datos de cobro</Text>
        <Text style={styles.hint}>
          El admin del pool te paga honorarios por fuera de la app. Publicá tu CBU para recibir transferencias.
        </Text>
        {adminCbu ? (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>CBU del administrador del pool</Text>
            <Text style={styles.cbu}>{adminCbu}</Text>
          </View>
        ) : null}
        <Text style={styles.label}>Tu CBU (22 dígitos)</Text>
        <TextInput
          style={styles.input}
          value={cbu}
          onChangeText={setCbu}
          keyboardType="number-pad"
          placeholder="0000000000000000000000"
        />
        <Text style={styles.label}>Alias (opcional)</Text>
        <TextInput style={styles.input} value={alias} onChangeText={setAlias} placeholder="mi.alias" />
        <TouchableOpacity style={styles.btn} onPress={() => void guardar()} disabled={loading}>
          <Text style={styles.btnText}>Guardar</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.link}>Volver</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  scroll: { padding: 20, gap: 12 },
  title: { fontSize: 22, fontWeight: '700' },
  hint: { fontSize: 14, color: '#555', marginBottom: 8 },
  label: { fontSize: 14, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12, fontSize: 16 },
  btn: { backgroundColor: '#2563eb', padding: 14, borderRadius: 8, alignItems: 'center', marginTop: 8 },
  btnText: { color: '#fff', fontWeight: '600' },
  link: { color: '#2563eb', textAlign: 'center', marginTop: 16 },
  card: { backgroundColor: '#f3f4f6', padding: 12, borderRadius: 8 },
  cardLabel: { fontSize: 13, fontWeight: '600' },
  cbu: { fontFamily: 'monospace', marginTop: 4, fontSize: 13 },
});
