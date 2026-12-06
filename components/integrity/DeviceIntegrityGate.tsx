import React, { ReactNode, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { BrandLoader } from '@/components/ui/loaders/BrandLoader';
import { useDeviceIntegrity } from '@/context/DeviceIntegrityProvider';
import { useDeviceChecksOff, useVersionCheck } from '@/context/VersionCheckProvider';
import { useColorScheme } from '@/hooks/useColorScheme';
import { getThemeColors } from '@/utils/themeColors';
import { DeviceBlockedScreen } from './DeviceBlockedScreen';
import { RootedDeviceNotice } from './RootedDeviceNotice';

export interface DeviceIntegrityGateProps {
  children: ReactNode;
}

export function DeviceIntegrityGate({ children }: DeviceIntegrityGateProps): React.ReactElement {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const checksOff = useDeviceChecksOff();
  const { refreshConfig } = useVersionCheck();
  const { status, rootedNoticeVisible, recheck, dismissRootedNotice } = useDeviceIntegrity();

  const handleRetry = useCallback(async () => {
    await Promise.all([recheck(), refreshConfig()]);
  }, [recheck, refreshConfig]);

  if (checksOff) return <>{children}</>;

  if (status === 'checking') {
    return (
      <View style={[styles.loading, { backgroundColor: themeColors.background }]}>
        <BrandLoader />
      </View>
    );
  }

  if (status === 'blocked') return <DeviceBlockedScreen onRetry={handleRetry} />;

  return (
    <>
      {children}
      <RootedDeviceNotice visible={rootedNoticeVisible} onDismiss={dismissRootedNotice} />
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
