import type { DeviceIntegritySignals, DeviceIntegrityStatus } from '@/types/deviceIntegrity.types';

export function statusFromSignals(
  signals: DeviceIntegritySignals
): Exclude<DeviceIntegrityStatus, 'checking'> {
  if (signals.debuggerAttached || signals.hooked || signals.tampered) return 'blocked';
  if (signals.rooted) return 'rooted';
  return 'ok';
}
