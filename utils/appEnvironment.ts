import * as Application from 'expo-application';

export const PRODUCTION_APPLICATION_ID = 'be.protestbase.app';

export function isProductionApp(): boolean {
  return Application.applicationId === PRODUCTION_APPLICATION_ID;
}
