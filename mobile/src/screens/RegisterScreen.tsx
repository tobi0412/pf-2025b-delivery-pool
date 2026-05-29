import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { VehicleType } from '../types/repartidor';
import { formatAppError } from '../utils/errors';

type Props = {
  onIrALogin: () => void;
};

const VEHICLE_OPTIONS: { value: VehicleType; label: string }[] = [
  { value: 'BIKE', label: 'Bici' },
  { value: 'MOTORCYCLE', label: 'Moto' },
  { value: 'CAR', label: 'Auto' },
];

export default function RegisterScreen({ onIrALogin }: Props) {
  const { registrar } = useAuth();
  const [firstName, setFirstName] = useState('');
  const [surname, setSurname] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [identification, setIdentification] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [payoutCbu, setPayoutCbu] = useState('');
  const [payoutAlias, setPayoutAlias] = useState('');
  const [password, setPassword] = useState('');
  const [type, setType] = useState<VehicleType>('MOTORCYCLE');
  const [loading, setLoading] = useState(false);

  const onSubmit = async () => {
    if (
      !firstName.trim() ||
      !surname.trim() ||
      !email.trim() ||
      !phone.trim() ||
      !identification.trim() ||
      !licensePlate.trim() ||
      !payoutCbu.trim() ||
      password.length < 8
    ) {
      Alert.alert(
        'Datos incompletos',
        'Completá todos los campos. La contraseña debe tener al menos 8 caracteres.',
      );
      return;
    }
    const normalizedCbu = payoutCbu.replace(/\s+/g, '');
    if (!/^\d{22}$/.test(normalizedCbu)) {
      Alert.alert('CBU inválido', 'El CBU debe tener 22 dígitos.');
      return;
    }

    try {
      setLoading(true);
      const { needsEmailConfirmation } = await registrar({
        first_name: firstName.trim(),
        surname: surname.trim(),
        email: email.trim(),
        phone: phone.trim(),
        identification: identification.trim(),
        license_plate: licensePlate.trim(),
        payout_cbu: normalizedCbu,
        payout_alias: payoutAlias.trim(),
        password,
        type,
      });

      if (needsEmailConfirmation) {
        Alert.alert(
          'Confirmá tu email',
          `Enviamos un enlace a ${email.trim()}.\n\nDespués de confirmar, volvé a la app e iniciá sesión con la misma contraseña. Tu perfil de repartidor se completará al entrar.`,
          [{ text: 'Ir a login', onPress: onIrALogin }],
        );
        return;
      }

      Alert.alert('Listo', 'Tu cuenta de repartidor fue creada.');
    } catch (error) {
      Alert.alert('No se pudo registrar', formatAppError(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>Crear cuenta</Text>
          <Text style={styles.subtitle}>Registro de repartidor</Text>

          <TextInput
            style={styles.input}
            placeholder="Nombre"
            value={firstName}
            onChangeText={setFirstName}
          />
          <TextInput
            style={styles.input}
            placeholder="Apellido"
            value={surname}
            onChangeText={setSurname}
          />
          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextInput
            style={styles.input}
            placeholder="Teléfono"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
          <TextInput
            style={styles.input}
            placeholder="DNI / identificación"
            value={identification}
            onChangeText={setIdentification}
          />
          <TextInput
            style={styles.input}
            placeholder="Patente"
            value={licensePlate}
            onChangeText={setLicensePlate}
            autoCapitalize="characters"
          />

          <TextInput
            style={styles.input}
            placeholder="CBU de cobro"
            value={payoutCbu}
            onChangeText={setPayoutCbu}
            keyboardType="number-pad"
            maxLength={22}
          />
          <TextInput
            style={styles.input}
            placeholder="Alias de cobro (opcional)"
            value={payoutAlias}
            onChangeText={setPayoutAlias}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>Vehículo</Text>
          <View style={styles.vehicleRow}>
            {VEHICLE_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={[styles.chip, type === opt.value && styles.chipActive]}
                onPress={() => setType(opt.value)}
              >
                <Text style={[styles.chipText, type === opt.value && styles.chipTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TextInput
            style={styles.input}
            placeholder="Contraseña (mín. 8)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={onSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Registrarme</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.linkWrap} onPress={onIrALogin}>
            <Text style={styles.link}>
              ¿Ya tenés cuenta? <Text style={styles.linkBold}>Iniciar sesión</Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  flex: { flex: 1 },
  scroll: { padding: 24, paddingBottom: 40 },
  title: { fontSize: 26, fontWeight: '700', color: '#333', textAlign: 'center' },
  subtitle: {
    fontSize: 15,
    color: '#666',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  label: { fontSize: 14, color: '#555', marginBottom: 8 },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 10,
  },
  vehicleRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  chip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ccc',
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  chipActive: { backgroundColor: '#667eea', borderColor: '#667eea' },
  chipText: { color: '#555', fontWeight: '500' },
  chipTextActive: { color: '#fff' },
  button: {
    backgroundColor: '#667eea',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  linkWrap: { marginTop: 20, alignItems: 'center' },
  link: { fontSize: 15, color: '#666' },
  linkBold: { color: '#667eea', fontWeight: '600' },
});
