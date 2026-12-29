import { eventPathFromLink } from '@/utils/deepLinkValidation';
import { logger } from '@/utils/logger';

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  const whenRefused = initial ? '/' : null;
  try {
    return eventPathFromLink(path) ?? whenRefused;
  } catch (error) {
    logger.warn('[Links] Could not read an incoming link', {
      error: error instanceof Error ? error.name : 'unknown',
    });
    return whenRefused;
  }
}
