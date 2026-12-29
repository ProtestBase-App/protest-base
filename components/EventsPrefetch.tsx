import { useEffect } from 'react';

import { apiPrefixReady } from '@/services/api';
import { startEventsPrefetch } from '@/services/eventsBootstrap';
import { logger } from '@/utils/logger';

export function EventsPrefetch() {
  useEffect(() => {
    let cancelled = false;

    apiPrefixReady
      .then(() => {
        if (cancelled) return;
        startEventsPrefetch();
      })
      .catch((error) => {
        logger.warn('[EventsPrefetch] Could not start the early events fetch', {
          error: error instanceof Error ? error.message : String(error),
        });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
