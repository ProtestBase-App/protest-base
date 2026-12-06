import React, { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useVersionCheck } from '@/context/VersionCheckProvider';
import { MaintenanceScreen } from './MaintenanceScreen';
import { UpdateRequiredScreen } from './UpdateRequiredScreen';
import { UpdatePrompt } from './UpdatePrompt';
import { Colors } from '@/constants/Colors';
import { BrandLoader } from '@/components/ui/loaders/BrandLoader';

interface VersionGateProps {
  children: ReactNode;
}

export function VersionGate({ children }: VersionGateProps): React.ReactElement {
  const colorScheme = useColorScheme();
  const {
    isLoading,
    showMaintenanceScreen,
    showBlockingUpdateScreen,
    showDismissibleUpdatePrompt,
    maintenanceMessage,
    updateMessage,
    openStore,
    dismissUpdatePrompt,
  } = useVersionCheck();

  if (isLoading) {
    const backgroundColor =
      colorScheme === 'dark' ? Colors.dark.background : Colors.light.background;

    return (
      <View style={[styles.loading, { backgroundColor }]}>
        <BrandLoader />
      </View>
    );
  }

  if (showMaintenanceScreen) {
    return <MaintenanceScreen message={maintenanceMessage} />;
  }

  if (showBlockingUpdateScreen) {
    return <UpdateRequiredScreen message={updateMessage} onUpdate={openStore} />;
  }

  return (
    <>
      {children}
      <UpdatePrompt
        visible={showDismissibleUpdatePrompt}
        message={updateMessage}
        onUpdate={openStore}
        onDismiss={dismissUpdatePrompt}
      />
    </>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
