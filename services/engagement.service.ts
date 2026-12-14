import api from './api';
import { logger } from '@/utils/logger';

interface EventSaveCountResponse {
  success: boolean;
  data: { save_count: number };
}

interface EventLikeCountResponse {
  success: boolean;
  data: { like_count: number };
}

interface OrgFollowerCountResponse {
  success: boolean;
  data: { follower_count: number };
}

const handleEngagementError = (action: string, error: any): never => {
  if (error.response?.status === 401) {
    throw new Error('Please log in to perform this action');
  }
  if (error.response?.status === 403) {
    throw new Error('You do not have permission to perform this action');
  }
  if (error.response?.status === 404) {
    throw new Error('Resource not found');
  }
  throw new Error(error.response?.data?.error || error.message || `Failed to ${action}`);
};

export async function saveEventOnServer(eventId: string): Promise<number> {
  try {
    const response = await api.post<EventSaveCountResponse>(
      `/events/${encodeURIComponent(eventId)}/save`
    );
    if (!response.data.success) {
      throw new Error('Failed to save event');
    }
    logger.debug('[Engagement] save', { eventId, count: response.data.data.save_count });
    return response.data.data.save_count;
  } catch (error: any) {
    return handleEngagementError('save event', error);
  }
}

export async function unsaveEventOnServer(eventId: string): Promise<number> {
  try {
    const response = await api.delete<EventSaveCountResponse>(
      `/events/${encodeURIComponent(eventId)}/save`
    );
    if (!response.data.success) {
      throw new Error('Failed to unsave event');
    }
    logger.debug('[Engagement] unsave', { eventId, count: response.data.data.save_count });
    return response.data.data.save_count;
  } catch (error: any) {
    return handleEngagementError('unsave event', error);
  }
}

export async function likeEventOnServer(eventId: string): Promise<number> {
  try {
    const response = await api.post<EventLikeCountResponse>(
      `/events/${encodeURIComponent(eventId)}/like`
    );
    if (!response.data.success) {
      throw new Error('Failed to like event');
    }
    logger.debug('[Engagement] like', { eventId, count: response.data.data.like_count });
    return response.data.data.like_count;
  } catch (error: any) {
    return handleEngagementError('like event', error);
  }
}

export async function unlikeEventOnServer(eventId: string): Promise<number> {
  try {
    const response = await api.delete<EventLikeCountResponse>(
      `/events/${encodeURIComponent(eventId)}/like`
    );
    if (!response.data.success) {
      throw new Error('Failed to unlike event');
    }
    logger.debug('[Engagement] unlike', { eventId, count: response.data.data.like_count });
    return response.data.data.like_count;
  } catch (error: any) {
    return handleEngagementError('unlike event', error);
  }
}

export async function followOrganizationOnServer(organizationId: string): Promise<number> {
  try {
    const response = await api.post<OrgFollowerCountResponse>(
      `/organizations/${encodeURIComponent(organizationId)}/follow`
    );
    if (!response.data.success) {
      throw new Error('Failed to follow organization');
    }
    logger.debug('[Engagement] follow-org', {
      organizationId,
      count: response.data.data.follower_count,
    });
    return response.data.data.follower_count;
  } catch (error: any) {
    return handleEngagementError('follow organization', error);
  }
}

export async function unfollowOrganizationOnServer(organizationId: string): Promise<number> {
  try {
    const response = await api.delete<OrgFollowerCountResponse>(
      `/organizations/${encodeURIComponent(organizationId)}/follow`
    );
    if (!response.data.success) {
      throw new Error('Failed to unfollow organization');
    }
    logger.debug('[Engagement] unfollow-org', {
      organizationId,
      count: response.data.data.follower_count,
    });
    return response.data.data.follower_count;
  } catch (error: any) {
    return handleEngagementError('unfollow organization', error);
  }
}
