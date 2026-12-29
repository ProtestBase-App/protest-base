import React from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { useColorScheme } from '@/hooks/useColorScheme';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import CustomButton from '@/components/CustomButton';
import { Colors } from '@/constants/Colors';
import { Spacing, IconSizes } from '@/constants/DesignTokens';
import { t } from '@/utils/i18n';

interface UpdateRequiredScreenProps {
  message: string | null;
  onUpdate: () => void;
}

export function UpdateRequiredScreen({
  message,
  onUpdate,
}: UpdateRequiredScreenProps): React.ReactElement {
  const colorScheme = useColorScheme();
  const iconColor = colorScheme === 'dark' ? Colors.dark.tint : Colors.light.tint;

  return (
    <ThemedView style={styles.wrapper}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.container}>
          <Ionicons name="download-outline" size={IconSizes['3xl'] * 2} color={iconColor} />
          <ThemedText type="title" style={styles.title}>
            {t('version.updateRequired.title')}
          </ThemedText>
          <View style={styles.texts}>
            <ThemedText style={styles.message}>
              {message || t('version.updateRequired.message')}
            </ThemedText>
            {Platform.OS === 'android' && (
              <ThemedText type="cardMetadata" style={styles.message}>
                {t('version.otherSource')}
              </ThemedText>
            )}
          </View>
          <CustomButton
            title={t('version.updateRequired.button')}
            handlePress={onUpdate}
            containerStyles={styles.button}
            isLoading={false}
          />
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing['2xl'],
  },
  title: {
    marginTop: Spacing.xl,
    marginBottom: Spacing.lg,
    textAlign: 'center',
  },
  texts: {
    gap: Spacing.md,
    marginBottom: Spacing['2xl'],
  },
  message: {
    textAlign: 'center',
    opacity: 0.7,
  },
  button: {
    minWidth: 200,
  },
});
