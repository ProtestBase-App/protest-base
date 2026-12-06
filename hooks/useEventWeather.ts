import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Event } from '@/types/event.types';
import { EventWeather } from '@/types/weather.types';
import { getEventWeather } from '@/services/weather.service';
import { getTodayDateKeyInBelgium } from '@/utils/calendarUtils';
import { getWeatherFingerprint, isWeatherEligible } from '@/utils/weatherEligibility';

export interface UseEventWeatherOptions {
  isOffline: boolean;
}

export interface UseEventWeatherResult {
  weather: EventWeather | null;
  refresh: () => Promise<void>;
}

interface WeatherState {
  eventId: string | null;
  weather: EventWeather | null;
}

const isEligibleNow = (event: Event): boolean =>
  isWeatherEligible(event, getTodayDateKeyInBelgium(), new Date());

export function useEventWeather(
  rawEvent: Event | null,
  { isOffline }: UseEventWeatherOptions
): UseEventWeatherResult {
  const eventId = rawEvent?.$id ?? null;
  const eligible = useMemo(() => rawEvent !== null && isEligibleNow(rawEvent), [rawEvent]);
  const fingerprint = rawEvent ? getWeatherFingerprint(rawEvent) : '';

  const [state, setState] = useState<WeatherState>({ eventId: null, weather: null });

  const eventIdRef = useRef(eventId);
  useEffect(() => {
    eventIdRef.current = eventId;
  });
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!eventId || !eligible) return;
    let active = true;
    void getEventWeather(eventId, { cacheOnly: isOffline, fingerprint }).then((weather) => {
      if (active) setState({ eventId, weather });
    });
    return () => {
      active = false;
    };
  }, [eventId, eligible, isOffline, fingerprint]);

  const refresh = useCallback(async () => {
    if (!eventId || !eligible || isOffline) return;
    const weather = await getEventWeather(eventId, { force: true, fingerprint });
    if (mountedRef.current && eventIdRef.current === eventId) {
      setState({ eventId, weather });
    }
  }, [eventId, eligible, isOffline, fingerprint]);

  return {
    weather: eligible && state.eventId === eventId ? state.weather : null,
    refresh,
  };
}
