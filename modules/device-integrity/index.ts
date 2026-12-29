import { requireOptionalNativeModule } from 'expo';
import type { DeviceIntegritySignals } from './src/DeviceIntegrity.types';

export type { DeviceIntegritySignals } from './src/DeviceIntegrity.types';

interface DeviceIntegrityNativeModule {
  checkAsync(): Promise<DeviceIntegritySignals>;
}

const NativeDeviceIntegrity =
  requireOptionalNativeModule<DeviceIntegrityNativeModule>('DeviceIntegrity');

export function checkDeviceIntegrityAsync(): Promise<DeviceIntegritySignals> {
  if (!NativeDeviceIntegrity) {
    return Promise.reject(new Error('The DeviceIntegrity native module is not linked'));
  }
  return NativeDeviceIntegrity.checkAsync();
}
