import api from './api';
import { logger } from '@/utils/logger';

export interface EventViewResponse {
  success: boolean;
  view_count: number;
}

export const trackEventView = async (eventId: string): Promise<EventViewResponse> => {
  const defaultResponse: EventViewResponse = {
    success: false,
    view_count: 0,
  };

  try {
    const response = await api.post<{
      success: boolean;
      view_count?: number;
      data?: {
        view_count: number;
      };
    }>(`/events/${encodeURIComponent(eventId)}/view`, {}, { skipAuth: true });

    if (!response.data.success) {
      logger.warn('Event view tracking returned unsuccessful response', {
        eventId,
        response: response.data,
      });
      return defaultResponse;
    }

    const viewCount = response.data.data?.view_count ?? response.data.view_count ?? 0;

    return {
      success: true,
      view_count: viewCount,
    };
  } catch (error: any) {
    logger.error('Failed to track event view', {
      eventId,
      error: error.response?.data?.error || error.message || 'Unknown error',
      status: error.response?.status,
    });

    return defaultResponse;
  }
};
