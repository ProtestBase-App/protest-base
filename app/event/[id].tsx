import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { StyleSheet, TouchableOpacity, Alert, View, type ViewInstance } from 'react-native';
import { BrandLoader } from '@/components/ui/loaders/BrandLoader';
import { useColorScheme } from '@/hooks/useColorScheme';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

import {
  getEventByIdBackend,
  cancelEvent,
  cancelSeries,
  EventAlreadyCancelledError,
  EventNotFoundError,
  EventNetworkError,
  PastEventCancelError,
} from '@/services/event.service';
import type { Event } from '@/services/event.service';
import type { SeriesScope } from '@/types/eventSeries.types';
import { trackEventView } from '@/services/eventView.service';
import { canUserEditEvent } from '@/utils/eventPermissions';
import { getEffectiveEndTime, hasEventEnded } from '@/utils/eventStatus';
import { formatEventForDisplay, FormattedEvent } from '@/utils/eventFormatters';
import { openMap } from '@/utils/mapHelpers';
import { shareEventWithAlert } from '@/utils/shareHelpers';
import EventDetailed from '@/components/EventDetailed';
import CreatorActionSheet from '@/components/CreatorActionSheet';
import { SaveAsTemplateDialog } from '@/components/SaveAsTemplateDialog';
import CancelEventModal from '@/components/CancelEventModal';
import { SeriesBadge } from '@/components/SeriesBadge';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useGlobalContext } from '@/context/GlobalProvider';
import { useSavedEvents } from '@/context/SavedEventsProvider';
import { useLikedEvents } from '@/context/LikedEventsProvider';
import { usePostalCodes } from '@/context/PostalCodeProvider';
import { useUserOrganizations } from '@/context/UserOrganizationsProvider';
import { useConnectivity } from '@/context/ConnectivityProvider';
import { useIsOrganizationMember } from '@/context/UserOrganizationsProvider';
import { useRecurringEventsEnabled } from '@/context/VersionCheckProvider';
import { useEventSeries } from '@/hooks/useEventSeries';
import { useReturnFocus } from '@/hooks/useOverlayFocus';
import { useEventWeather } from '@/hooks/useEventWeather';
import { Routes, DynamicRoutes } from '@/constants/Routes';
import { IconSizes, Spacing, Typography } from '@/constants/DesignTokens';
import { getThemeColors } from '@/utils/themeColors';
import { t } from '@/utils/i18n';
import { assertOnlineOrAlert } from '@/utils/offlineGuard';

import { logger } from '@/utils/logger';
import { resolveEventCityLabel } from '@/utils/eventLocation';
import { getCountryLabel } from '@/utils/countryOptions';
import { seriesBadgeText, seriesErrorMessage } from '@/utils/recurrence';

export default function EventDetails() {
  const {
    user,
    isLogged,
    userLanguage,
    eventsCache,
    refetchEvents,
    upsertEventInCache,
    removeEventFromCache,
  } = useGlobalContext();
  const { isOffline } = useConnectivity();
  const { saveEvent, unsaveEvent, isSaved } = useSavedEvents();
  const { likeEvent, unlikeEvent, isLiked } = useLikedEvents();
  const { loading: postalCodesLoading, getSubMunicipalityName } = usePostalCodes();
  const { userOrganizations } = useUserOrganizations();
  const { id, isCreated } = useLocalSearchParams<{ id: string | string[]; isCreated?: string }>();
  const insets = useSafeAreaInsets();

  const eventId = Array.isArray(id) ? id[0] : id;

  const cachedEvent = eventId ? eventsCache[eventId] : undefined;

  const [rawEvent, setRawEvent] = useState<Event | null>(() => cachedEvent ?? null);
  const [loading, setLoading] = useState(() => !cachedEvent);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const manageRef = useRef<ViewInstance>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  useReturnFocus(saveTemplateOpen ? 'dialog' : null, () => manageRef);
  const [isCancelling, setIsCancelling] = useState(false);
  const [viewCount, setViewCount] = useState(() => cachedEvent?.view_count ?? 0);

  const { weather, refresh: refreshWeather } = useEventWeather(rawEvent, { isOffline });

  const recurringEnabled = useRecurringEventsEnabled();
  const isOrganizationMember = useIsOrganizationMember(rawEvent?.organization_id);
  const seriesId = recurringEnabled && isOrganizationMember ? (rawEvent?.series_id ?? null) : null;
  const { series, refresh: refreshSeries } = useEventSeries(seriesId);

  const event = useMemo<FormattedEvent | null>(
    () => (rawEvent ? formatEventForDisplay(rawEvent, userLanguage) : null),
    [rawEvent, userLanguage]
  );

  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const [userCanEdit, setUserCanEdit] = useState(false);

  const isEventSaved = isSaved(eventId);
  const isEventLiked = isLiked(eventId);

  const trackedEventId = useRef<string | null>(null);

  const eventsCacheRef = useRef(eventsCache);
  useEffect(() => {
    eventsCacheRef.current = eventsCache;
  });

  useEffect(() => {
    if (!eventId) {
      setError(t('events.detailLoadError'));
      setLoading(false);
      return;
    }

    let isMounted = true;

    const cached = eventsCacheRef.current[eventId];
    if (cached) {
      setRawEvent(cached);
      setViewCount(cached.view_count ?? 0);
      setError(null);
      setLoading(false);
    }

    const loadEvent = async () => {
      try {
        if (!cached) {
          setLoading(true);
        }
        setError(null);

        const fetched = await getEventByIdBackend(eventId, true);
        if (!isMounted) return;

        setRawEvent(fetched);
        upsertEventInCache(fetched);
        setViewCount(fetched.view_count ?? 0);

        if (trackedEventId.current !== eventId) {
          trackedEventId.current = eventId;
          try {
            const viewResult = await trackEventView(eventId);
            if (isMounted && viewResult?.success) {
              setViewCount(viewResult.view_count);
            }
          } catch (trackError) {
            logger.info('Event view tracking failed:', { error: trackError });
          }
        }
      } catch (err) {
        if (!isMounted) return;
        if (cached && !(err instanceof EventNotFoundError)) {
          logger.warn('Event revalidation failed; keeping the cached copy', {
            eventId,
            error: err,
          });
          return;
        }
        logger.error('Failed to load event:', { eventId, error: err });
        setRawEvent(null);
        if (err instanceof EventNotFoundError) {
          setError(t('events.detailNotFound'));
          removeEventFromCache(eventId);
        } else if (err instanceof EventNetworkError) {
          setError(t('events.detailNetworkError'));
        } else {
          setError(t('events.detailLoadError'));
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void loadEvent();

    return () => {
      isMounted = false;
    };
  }, [eventId]);

  useEffect(() => {
    if (isLogged && user && event) {
      const userOrgIds = userOrganizations.map((org) => org.$id);
      setUserCanEdit(
        canUserEditEvent(event.organization_id, userOrgIds, event.startDateFull, event.endDateFull)
      );
    } else {
      setUserCanEdit(false);
    }
  }, [event, user, isLogged, userOrganizations]);

  const onRefresh = async () => {
    try {
      setRefreshing(true);
      setError(null);
      void refreshWeather();
      const fetchedEvent = await getEventByIdBackend(eventId, true);
      setRawEvent(fetchedEvent);
      upsertEventInCache(fetchedEvent);
      refetchEvents().catch((refreshErr) => {
        logger.warn('Global events cache refresh failed', { error: refreshErr });
      });
    } catch (err) {
      logger.error('Failed to refresh event:', { eventId, error: err });
      Alert.alert(t('home.refreshFailed'), t('home.refreshFailedMessage'));
    } finally {
      setRefreshing(false);
    }
  };

  const handleBackPress = () => {
    if (isCreated === 'true') {
      router.push(Routes.MORE);
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.push(Routes.HOME);
    }
  };

  const handleSave = async () => {
    try {
      const endsAt = rawEvent ? getEffectiveEndTime(rawEvent).getTime() : undefined;
      const newCount = isEventSaved ? await unsaveEvent(eventId) : await saveEvent(eventId, endsAt);
      if (newCount !== null) {
        setRawEvent((prev) => (prev ? { ...prev, save_count: newCount } : prev));
      }
    } catch (err) {
      logger.error('Failed to toggle save event:', { error: err });
    }
  };

  const handleLike = async () => {
    try {
      const newCount = isEventLiked ? await unlikeEvent(eventId) : await likeEvent(eventId);
      if (newCount !== null) {
        setRawEvent((prev) => (prev ? { ...prev, like_count: newCount } : prev));
      }
    } catch (err) {
      logger.error('Failed to toggle like:', { error: err });
    }
  };

  const alertPastCancel = () => {
    setCancelModalOpen(false);
    Alert.alert(t('events.cancelPast'), '');
  };

  const handleConfirmCancel = async (scope: SeriesScope) => {
    if (!assertOnlineOrAlert(isOffline)) return;
    if (scope === 'following' && seriesId) {
      await cancelFollowing(seriesId);
      return;
    }
    if (rawEvent && hasEventEnded(rawEvent)) {
      alertPastCancel();
      return;
    }
    try {
      setIsCancelling(true);
      const result = await cancelEvent(eventId);
      setRawEvent((prev) =>
        prev
          ? {
              ...prev,
              status: 'cancelled',
              cancelled_at: result.cancelled_at,
              cancellation_reason: result.cancellation_reason,
            }
          : prev
      );
      setCancelModalOpen(false);
      Alert.alert(t('common.success'), t('events.cancelSuccess'));
      refetchEvents().catch((refreshErr) => {
        logger.warn('Global events cache refresh failed', { error: refreshErr });
      });
    } catch (err) {
      if (err instanceof EventAlreadyCancelledError) {
        setCancelModalOpen(false);
        Alert.alert(t('events.alreadyCancelled'), '');
        try {
          const fetched = await getEventByIdBackend(eventId, true);
          setRawEvent(fetched);
        } catch (refetchErr) {
          logger.warn('Event refetch after cancel conflict failed', { eventId, error: refetchErr });
        }
        return;
      }
      if (err instanceof PastEventCancelError) {
        alertPastCancel();
        return;
      }
      logger.error('Failed to cancel event:', { eventId, error: err });
      Alert.alert(t('common.error'), err instanceof Error ? err.message : t('events.cancelError'));
    } finally {
      setIsCancelling(false);
    }
  };

  const cancelFollowing = async (id: string) => {
    try {
      setIsCancelling(true);
      const result = await cancelSeries(id, { fromEventId: eventId });
      const thisDateCancelled = result.series?.occurrences.some(
        (occurrence) => occurrence.$id === eventId && occurrence.status === 'cancelled'
      );
      if (thisDateCancelled) {
        setRawEvent((prev) =>
          prev ? { ...prev, status: 'cancelled', cancelled_at: new Date().toISOString() } : prev
        );
      }
      setCancelModalOpen(false);
      Alert.alert(t('common.success'), t('series.messages.cancelled', { count: result.cancelled }));
      void refreshSeries();
      refetchEvents().catch((refreshErr) => {
        logger.warn('Global events cache refresh failed', { error: refreshErr });
      });
    } catch (err) {
      logger.error('Failed to cancel the series:', { eventId, error: err });
      setCancelModalOpen(false);
      Alert.alert(t('common.error'), seriesErrorMessage(err, userLanguage));
    } finally {
      setIsCancelling(false);
    }
  };

  const handleOrganizerPress = (orgId: string) => {
    router.push(DynamicRoutes.organizer(orgId));
  };

  const handleOpenEdit = () => {
    router.replace(DynamicRoutes.eventEdit(eventId, { isCreated: isCreated === 'true' }));
  };

  const handleOpenDirections = () => {
    if (!event?.geocod_lat || !event?.geocod_lng) return;
    const cityLabel =
      event.postal_code && event.country
        ? getSubMunicipalityName(String(event.postal_code), event.country, event.city)
        : '';
    const address = [
      event.street_address,
      event.postal_code,
      cityLabel || event.city,
      event.country ? getCountryLabel(event.country, userLanguage) : '',
    ]
      .filter(Boolean)
      .join(', ');
    openMap(event.geocod_lat, event.geocod_lng, address);
  };

  const isSharingRef = useRef(false);

  const handleShare = async () => {
    if (!rawEvent || isSharingRef.current) return;
    isSharingRef.current = true;
    try {
      const cityLabel = resolveEventCityLabel(rawEvent, getSubMunicipalityName);
      await shareEventWithAlert(rawEvent, userLanguage, cityLabel);
    } finally {
      isSharingRef.current = false;
    }
  };

  if (loading || postalCodesLoading) {
    return (
      <ThemedView style={styles.splashContainer}>
        <BrandLoader />
      </ThemedView>
    );
  }

  if (error || !event) {
    return (
      <ThemedView style={styles.wrapper}>
        <SafeAreaView style={styles.safeArea}>
          <ThemedView style={styles.container}>
            <ThemedView style={styles.errorContainer}>
              <IconSymbol name="exclamationmark.triangle" size={48} color={themeColors.tint} />
              <ThemedText style={styles.errorTitle}>{t('common.error')}</ThemedText>
              <ThemedText style={styles.errorMessage}>{error || t('errors.notFound')}</ThemedText>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={onRefresh}
                style={[styles.retryButton, { backgroundColor: themeColors.cta }]}
              >
                <ThemedText style={styles.retryButtonText}>{t('common.tryAgain')}</ThemedText>
              </TouchableOpacity>
            </ThemedView>
          </ThemedView>
        </SafeAreaView>
      </ThemedView>
    );
  }

  const bottomInset = Math.max(insets.bottom, 16);

  return (
    <ThemedView style={styles.wrapper}>
      <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
        <ThemedView style={styles.container} aria-hidden={saveTemplateOpen}>
          <EventDetailed
            event={event}
            isCreator={userCanEdit}
            isEventSaved={isEventSaved}
            isEventLiked={isEventLiked}
            viewCount={viewCount}
            weather={weather}
            onBack={handleBackPress}
            onSave={handleSave}
            onLike={handleLike}
            onShare={handleShare}
            onOrganizerPress={handleOrganizerPress}
            onOpenCreatorMenu={() => setMenuOpen(true)}
            refreshing={refreshing}
            onRefresh={onRefresh}
            userLanguage={userLanguage}
            topInset={insets.top}
            seriesBadge={
              seriesId ? (
                <SeriesBadge
                  event={event}
                  label={series ? seriesBadgeText(series, userLanguage) : undefined}
                  testID="event-series-badge"
                />
              ) : undefined
            }
          />

          <View style={styles.stickyBar}>
            <LinearGradient
              colors={[themeColors.background + '00', themeColors.background]}
              style={styles.stickyBarGradient}
              pointerEvents="none"
            />
            <View
              style={[
                styles.stickyBarButtons,
                { backgroundColor: themeColors.background, paddingBottom: bottomInset },
              ]}
            >
              {userCanEdit ? (
                <>
                  <TouchableOpacity
                    ref={manageRef}
                    style={[
                      styles.iconButton,
                      {
                        backgroundColor: themeColors.buttonSecondaryBackground,
                        borderColor: themeColors.cardBorder,
                      },
                    ]}
                    testID="event-sticky-manage"
                    onPress={() => setMenuOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel={t('events.manage')}
                    accessibilityHint={t('a11y.hints.manageEvent')}
                  >
                    <IconSymbol name="ellipsis" size={IconSizes.md} color={themeColors.text} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    testID="event-sticky-edit"
                    style={[styles.primaryButton, { backgroundColor: themeColors.cta }]}
                    onPress={handleOpenEdit}
                    activeOpacity={0.85}
                  >
                    <IconSymbol name="pencil" size={IconSizes.md} color="white" />
                    <ThemedText style={styles.primaryButtonText}>
                      {t('events.editEvent')}
                    </ThemedText>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={[
                      styles.iconButton,
                      {
                        backgroundColor: isEventSaved
                          ? themeColors.tint
                          : themeColors.buttonSecondaryBackground,
                        borderColor: isEventSaved ? themeColors.tint : themeColors.cardBorder,
                      },
                    ]}
                    testID="event-sticky-save"
                    onPress={handleSave}
                    accessibilityRole="button"
                    accessibilityLabel={
                      isEventSaved ? t('events.savedEvent') : t('events.saveEvent')
                    }
                    accessibilityHint={t('a11y.hints.toggleSave')}
                  >
                    <IconSymbol
                      name={isEventSaved ? 'bookmark.fill' : 'bookmark'}
                      size={IconSizes.md}
                      color={isEventSaved ? 'white' : themeColors.text}
                    />
                  </TouchableOpacity>
                  {event.geocod_lat != null && event.geocod_lng != null && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      testID="button-directions"
                      style={[styles.primaryButton, { backgroundColor: themeColors.cta }]}
                      onPress={handleOpenDirections}
                      activeOpacity={0.85}
                    >
                      <IconSymbol
                        name="arrow.triangle.turn.up.right.diamond"
                        size={IconSizes.md}
                        color="white"
                      />
                      <ThemedText style={styles.primaryButtonText}>
                        {t('events.directions')}
                      </ThemedText>
                    </TouchableOpacity>
                  )}
                </>
              )}
            </View>
          </View>
        </ThemedView>
      </SafeAreaView>

      <CreatorActionSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onEditDetails={handleOpenEdit}
        onSaveAsTemplate={() => {
          if (assertOnlineOrAlert(isOffline)) setSaveTemplateOpen(true);
        }}
        onCancelEvent={() => setCancelModalOpen(true)}
        cancelDisabled={event.status === 'cancelled'}
        cancelHidden={!!rawEvent && hasEventEnded(rawEvent)}
      />

      {saveTemplateOpen && rawEvent && (
        <SaveAsTemplateDialog event={rawEvent} onClose={() => setSaveTemplateOpen(false)} />
      )}

      <CancelEventModal
        visible={cancelModalOpen}
        onDismiss={() => setCancelModalOpen(false)}
        onConfirm={handleConfirmCancel}
        submitting={isCancelling}
        inSeries={!!seriesId}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  splashContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing['2xl'],
  },
  errorTitle: {
    fontFamily: Typography.families.bold,
    fontSize: Typography.sizes.xl,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  errorMessage: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.base,
    textAlign: 'center',
    opacity: 0.7,
    marginBottom: Spacing.xl,
  },
  retryButton: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: 8,
  },
  retryButtonText: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.base,
    color: '#FFFFFF',
  },
  stickyBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  stickyBarGradient: {
    height: 32,
  },
  stickyBarButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
  },
  iconButton: {
    width: 54,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    flex: 1,
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    borderRadius: 14,
  },
  primaryButtonText: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.base,
    color: 'white',
  },
});
