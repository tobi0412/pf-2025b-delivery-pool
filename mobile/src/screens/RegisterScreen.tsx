import React, { useReducer } from 'react';
import { View, Text, TextInput, StyleSheet, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import OpacityPressable from '../components/OpacityPressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { VehicleType } from '../types/repartidor';
import { formatAppError } from '../utils/errors';
import {
  initialRegisterFormState,
  registerFormReducer,
  type RegisterFormField,
} from './register-screen-state';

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
  const [form, dispatch] = useReducer(registerFormReducer, initialRegisterFormState);
  const {
    firstName,
    surname,
    email,
    phone,
    identification,
    licensePlate,
    payoutCbu,
    payoutAlias,
    password,
    type,
    loading,
  } = form;

  const setField = (field: RegisterFormField, value: string) => {
    dispatch({ type: 'set_field', field, value });
  };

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
      dispatch({ type: 'set_loading', loading: true });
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
      dispatch({ type: 'set_loading', loading: false });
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
            onChangeText={(value) => setField('firstName', value)}
          />
          <TextInput
            style={styles.input}
            placeholder="Apellido"
            value={surname}
            onChangeText={(value) => setField('surname', value)}
          />
          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={(value) => setField('email', value)}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextInput
            style={styles.input}
            placeholder="Teléfono"
            value={phone}
            onChangeText={(value) => setField('phone', value)}
            keyboardType="phone-pad"
          />
          <TextInput
            style={styles.input}
            placeholder="DNI / identificación"
            value={identification}
            onChangeText={(value) => setField('identification', value)}
          />
          <TextInput
            style={styles.input}
            placeholder="Patente"
            value={licensePlate}
            onChangeText={(value) => setField('licensePlate', value)}
            autoCapitalize="characters"
          />

          <TextInput
            style={styles.input}
            placeholder="CBU de cobro"
            value={payoutCbu}
            onChangeText={(value) => setField('payoutCbu', value)}
            keyboardType="number-pad"
            maxLength={22}
          />
          <TextInput
            style={styles.input}
            placeholder="Alias de cobro (opcional)"
            value={payoutAlias}
            onChangeText={(value) => setField('payoutAlias', value)}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>Vehículo</Text>
          <View style={styles.vehicleRow}>
            {VEHICLE_OPTIONS.map((opt) => (
              <OpacityPressable
                key={opt.value}
                style={[styles.chip, type === opt.value && styles.chipActive]}
                onPress={() => dispatch({ type: 'set_type', value: opt.value })}
              >
                <Text style={[styles.chipText, type === opt.value && styles.chipTextActive]}>
                  {opt.label}
                </Text>
              </OpacityPressable>
            ))}
          </View>

          <TextInput
            style={styles.input}
            placeholder="Contraseña (mín. 8)"
            value={password}
            onChangeText={(value) => setField('password', value)}
            secureTextEntry
          />

          <OpacityPressable
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={onSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Registrarme</Text>
            )}
          </OpacityPressable>

          <OpacityPressable style={styles.linkWrap} onPress={onIrALogin}>
            <Text style={styles.link}>
              ¿Ya tenés cuenta? <Text style={styles.linkBold}>Iniciar sesión</Text>
            </Text>
          </OpacityPressable>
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
