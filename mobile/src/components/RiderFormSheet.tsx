import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { riderUi } from '../theme/rider-ui';

type SheetVariant = 'default' | 'danger';

type Props = {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  variant?: SheetVariant;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Contenido con scroll (lectura o formularios largos). Por defecto true. */
  scrollable?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
};

export function RiderFormField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={fieldStyles.wrap}>
      <Text style={fieldStyles.label}>{label}</Text>
      {hint ? <Text style={fieldStyles.hint}>{hint}</Text> : null}
      {children}
    </View>
  );
}

export function riderFormInputStyle() {
  return fieldStyles.input;
}

type FooterProps = {
  primaryLabel: string;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  primaryLoading?: boolean;
  primaryLoadingLabel?: string;
  secondaryLabel?: string;
  onSecondary?: () => void;
  secondaryDisabled?: boolean;
  primaryVariant?: SheetVariant;
  /** Si false, no muestra botón secundario aunque exista onSecondary */
  showSecondary?: boolean;
};

export function RiderFormSheetFooter({
  primaryLabel,
  onPrimary,
  primaryDisabled,
  primaryLoading,
  primaryLoadingLabel = 'Guardando…',
  secondaryLabel = 'Cancelar',
  onSecondary,
  secondaryDisabled,
  primaryVariant = 'default',
  showSecondary = true,
}: FooterProps) {
  const showCancel = showSecondary && onSecondary != null;

  return (
    <View style={footerStyles.wrap}>
      <TouchableOpacity
        style={[
          footerStyles.primary,
          primaryVariant === 'danger' && footerStyles.primaryDanger,
          (primaryDisabled || primaryLoading) && footerStyles.primaryDisabled,
        ]}
        onPress={onPrimary}
        disabled={primaryDisabled || primaryLoading}
      >
        <Text style={footerStyles.primaryText}>
          {primaryLoading ? primaryLoadingLabel : primaryLabel}
        </Text>
      </TouchableOpacity>
      {showCancel ? (
        <TouchableOpacity
          style={footerStyles.secondary}
          onPress={onSecondary}
          disabled={secondaryDisabled || primaryLoading}
        >
          <Text style={footerStyles.secondaryText}>{secondaryLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export default function RiderFormSheet({
  visible,
  onClose,
  title,
  subtitle,
  icon = 'file-document-edit-outline',
  variant = 'default',
  children,
  footer,
  scrollable = true,
  contentContainerStyle,
}: Props) {
  const accent = variant === 'danger' ? riderUi.danger : riderUi.accent;

  const body = scrollable ? (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.scrollContent, contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator
      bounces
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.staticBody, contentContainerStyle]}>{children}</View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.header}>
            <View style={styles.headerMain}>
              <View style={[styles.headerIcon, { backgroundColor: variant === 'danger' ? '#fef2f2' : riderUi.accentSoft }]}>
                <MaterialCommunityIcons name={icon} size={22} color={accent} />
              </View>
              <View style={styles.headerText}>
                <Text style={[styles.title, variant === 'danger' && styles.titleDanger]}>{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityLabel="Cerrar"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons name="close" size={22} color={riderUi.inkMuted} />
            </TouchableOpacity>
          </View>

          {body}

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: riderUi.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 12,
  },
  headerMain: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 4 },
  title: { fontSize: 20, fontWeight: '800', color: riderUi.ink },
  titleDanger: { color: riderUi.danger },
  subtitle: { fontSize: 14, color: riderUi.inkMuted, lineHeight: 20 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
  scrollContent: { padding: 18, paddingBottom: 28 },
  staticBody: { flex: 1, padding: 18 },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: riderUi.surface,
  },
});

const fieldStyles = StyleSheet.create({
  wrap: { marginBottom: 18 },
  label: { fontSize: 14, fontWeight: '700', color: riderUi.ink, marginBottom: 4 },
  hint: { fontSize: 13, color: riderUi.inkMuted, marginBottom: 8, lineHeight: 18 },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: riderUi.ink,
    backgroundColor: '#f8fafc',
  },
});

const footerStyles = StyleSheet.create({
  wrap: { gap: 8 },
  primary: {
    backgroundColor: riderUi.accent,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryDanger: { backgroundColor: riderUi.danger },
  primaryDisabled: { opacity: 0.45 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  secondary: { paddingVertical: 12, alignItems: 'center' },
  secondaryText: { color: riderUi.accent, fontWeight: '600', fontSize: 15 },
});
