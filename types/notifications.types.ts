import { NOTIFICATION_TYPES } from '@/constants/NotificationsConfig';

export type SavedDayEventSnapshot = {
  id: string;
  title: string;
  start: string;
  place: string | null;
  lat: number | null;
  lng: number | null;
};

export type SavedDayNotificationData = {
  type: typeof NOTIFICATION_TYPES.SAVED_DAY;
  dateKey: string;
  eventIds: string[];
  lang: string;
  events: SavedDayEventSnapshot[];
};

export type Remind1hNotificationData = {
  type: typeof NOTIFICATION_TYPES.REMIND_1H;
  eventId: string;
  lang: string;
};

export type ProtestNotificationData = SavedDayNotificationData | Remind1hNotificationData;
