import * as Application from 'expo-application';
import Constants from 'expo-constants';
import semverValid from 'semver/functions/valid';
import semverMajor from 'semver/functions/major';

let cached: string | null | undefined;

export function getInstalledAppVersion(): string | null {
  if (cached !== undefined) return cached;

  const expoVersion = Constants.expoConfig?.version;
  const nativeVersion = Application.nativeApplicationVersion;

  const isExpoGo =
    nativeVersion &&
    expoVersion &&
    semverValid(nativeVersion) &&
    semverValid(expoVersion) &&
    semverMajor(nativeVersion) > 50;

  if (isExpoGo && expoVersion) {
    cached = expoVersion;
    return cached;
  }

  cached = nativeVersion || expoVersion || null;
  return cached;
}

export function __resetAppVersionCacheForTests(): void {
  cached = undefined;
}
