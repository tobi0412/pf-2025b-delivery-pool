import React from 'react';
import { View, Text } from 'react-native';
import { riderFormFieldStyles } from './rider-form-field-styles';

type Props = {
  label: string;
  hint?: string;
  children: React.ReactNode;
};

export function RiderFormField({ label, hint, children }: Props) {
  return (
    <View style={riderFormFieldStyles.wrap}>
      <Text style={riderFormFieldStyles.label}>{label}</Text>
      {hint ? <Text style={riderFormFieldStyles.hint}>{hint}</Text> : null}
      {children}
    </View>
  );
}
