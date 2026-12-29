import * as ImagePicker from 'expo-image-picker';
import * as Calendar from 'expo-calendar/legacy';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { logger } from '@/utils/logger';

export type PermissionStatus = 'granted' | 'denied' | 'undetermined' | 'notUsed';

export async function getPhotoLibraryReadStatus(): Promise<PermissionStatus> {
  try {
    if (Platform.OS === 'android') {
      return 'notUsed';
    }
    const { status } = await ImagePicker.getMediaLibraryPermissionsAsync();
    return mapPermissionStatus(status);
  } catch (error) {
    logger.warn('Failed to get photo library read permission status', {
      error: error instanceof Error ? error.message : String(error),
    });
    return 'undetermined';
  }
}

export function calendarNeedsPermission(): boolean {
  return Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) < 17;
}

export async function getCalendarStatus(): Promise<PermissionStatus> {
  try {
    if (!calendarNeedsPermission()) {
      return 'notUsed';
    }
    const { status } = await Calendar.getCalendarPermissionsAsync();
    return mapPermissionStatus(status);
  } catch (error) {
    logger.warn('Failed to get calendar permission status', {
      error: error instanceof Error ? error.message : String(error),
    });
    return 'undetermined';
  }
}

export async function getNotificationsStatus(): Promise<PermissionStatus> {
  try {
    const settings = await Notifications.getPermissionsAsync();
    if (settings.granted) {
      return 'granted';
    }
    if (settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) {
      return 'granted';
    }
    if (settings.status === Notifications.PermissionStatus.UNDETERMINED) {
      return 'undetermined';
    }
    return 'denied';
  } catch (error) {
    logger.warn('Failed to get notification permission status', {
      error: error instanceof Error ? error.message : String(error),
    });
    return 'undetermined';
  }
}

export function openAppSettings(): void {
  Linking.openSettings().catch((error: unknown) => {
    logger.warn('[permissionHelpers] Could not open settings', {
      error: error instanceof Error ? error.message : String(error),
    });
  });
}

function mapPermissionStatus(
  status: ImagePicker.PermissionStatus | Calendar.PermissionStatus
): PermissionStatus {
  switch (status) {
    case ImagePicker.PermissionStatus.GRANTED:
      return 'granted';
    case ImagePicker.PermissionStatus.DENIED:
      return 'denied';
    case ImagePicker.PermissionStatus.UNDETERMINED:
      return 'undetermined';
    default:
      if (String(status) === 'limited') {
        return 'granted';
      }
      return 'undetermined';
  }
}

export async function getAllPermissionStatuses(): Promise<{
  photoLibraryRead: PermissionStatus;
  calendar: PermissionStatus;
  notifications: PermissionStatus;
}> {
  const [photoLibraryRead, calendar, notifications] = await Promise.all([
    getPhotoLibraryReadStatus(),
    getCalendarStatus(),
    getNotificationsStatus(),
  ]);

  return {
    photoLibraryRead,
    calendar,
    notifications,
  };
}
