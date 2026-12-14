import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import AsyncStorage from '@react-native-async-storage/async-storage';

import DraftBatchBar, {
  BATCH_BAR_BOTTOM_OFFSET,
  BATCH_BAR_CLEARANCE,
  BATCH_BAR_ROW_CLEARANCE,
} from '@/components/DraftBatchBar';
import DraftFiltersSheet, {
  DEFAULT_DRAFT_FILTERS,
  DraftFilters,
} from '@/components/DraftFiltersSheet';
import DraftListControls, {
  DraftStatusCounts,
  DraftStatusFilter,
} from '@/components/DraftListControls';
import DraftListRow from '@/components/DraftListRow';
import DuplicateEventModal from '@/components/DuplicateEventModal';
import SeriesScopeDialog from '@/components/SeriesScopeDialog';
import TriageEntryCard from '@/components/TriageEntryCard';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { BrandHeader } from '@/components/ui/BrandHeader';
import { DashedEmptyState } from '@/components/ui/DashedEmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { Toast } from '@/components/ui/Toast';
import { API_LIMITS } from '@/constants/ApiConfig';
import { Spacing, Typography } from '@/constants/DesignTokens';
import { DynamicRoutes, Routes } from '@/constants/Routes';
import { STORAGE_KEYS } from '@/constants/StorageConfig';
import { useGlobalContext } from '@/context/GlobalProvider';
import { useUserOrganizations } from '@/context/UserOrganizationsProvider';
import { useConnectivity } from '@/context/ConnectivityProvider';
import { useRecurringEventsEnabled } from '@/context/VersionCheckProvider';
import { useColorScheme } from '@/hooks/useColorScheme';
import { BATCH_PUBLISH_CAP, useBatchDelete, useBatchPublish } from '@/hooks/useBatchPublish';
import { useDuplicatePrompt } from '@/hooks/useDuplicatePrompt';
import { usePaginatedEvents } from '@/hooks/usePaginatedEvents';
import {
  deleteEvent,
  deleteSeriesOccurrences,
  getSeries,
  EventIncompleteError,
  EventNotDraftError,
  getDraftEventsForOrganizations,
  publishDraft,
} from '@/services/event.service';
import { DuplicateWarningReport, Event } from '@/types/event.types';
import type { SeriesScope } from '@/types/eventSeries.types';
import {
  DEFAULT_SORT_DIRECTION,
  DraftStatus,
  getDraftStatus,
  getEditedAgoParts,
  sortDrafts,
} from '@/utils/draftStatusUtils';
import { alertWithDuplicateWarning, duplicateHref } from '@/utils/duplicateEvents';
import { getPublishIssues, publishFieldToMessageKey } from '@/utils/eventPublishReadiness';
import { t } from '@/utils/i18n';
import { logger } from '@/utils/logger';
import { assertOnlineOrAlert } from '@/utils/offlineGuard';
import { isDraftsOnlyScope, seriesErrorMessage, upcomingOccurrences } from '@/utils/recurrence';
import { getThemeColors } from '@/utils/themeColors';

export default function DraftEventsScreen() {
  const {
    isLogged,
    loading: authLoading,
    userLanguage,
    refetchEvents,
    refreshUserEventCounts,
  } = useGlobalContext();
  const { userOrganizations } = useUserOrganizations();
  const { isOffline } = useConnectivity();
  const recurringEnabled = useRecurringEventsEnabled();
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);

  const hasMountedRef = useRef(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteScope, setDeleteScope] = useState<{
    event: Event;
    seriesId: string;
    followingIds: string[];
  } | null>(null);
  const mutationBusyRef = useRef(false);
  const confirmOpenRef = useRef(false);
  const openSwipeableRef = useRef<SwipeableMethods | null>(null);

  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<DraftFilters>(DEFAULT_DRAFT_FILTERS);
  const [statusFilter, setStatusFilter] = useState<DraftStatusFilter>('all');
  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false);
  const [controlsVersion, setControlsVersion] = useState(0);

  const sheetFiltersActive =
    filters.category !== null ||
    filters.source !== null ||
    filters.sort !== DEFAULT_DRAFT_FILTERS.sort;
  const hasActiveFilters = search !== '' || sheetFiltersActive || statusFilter !== 'all';
  const dataFiltersActive = search !== '' || filters.category !== null || filters.source !== null;

  const clearFilters = useCallback(() => {
    setSearch('');
    setFilters(DEFAULT_DRAFT_FILTERS);
    setStatusFilter('all');
    setControlsVersion((version) => version + 1);
  }, []);

  const {
    events: drafts,
    loading,
    refreshing,
    fetching,
    loadingMore,
    error,
    total,
    handleRefresh,
    handleEndReached,
  } = usePaginatedEvents<Event, Event>({
    fetchFn: async (pageSize, offset, organizationIds) => {
      const response = await getDraftEventsForOrganizations(organizationIds, {
        limit: pageSize,
        offset,
        search,
        category: filters.category ?? undefined,
        createdVia: filters.source ?? undefined,
      });
      return { events: response.events, total: response.total, limit: pageSize, offset };
    },
    formatFn: (events) => events,
    pageSize: API_LIMITS.EVENTS_MAX,
    refetchKey: `${search}|${filters.category ?? ''}|${filters.source ?? ''}`,
  });

  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());

  const [now, setNow] = useState(() => new Date());

  const { visibleDrafts, statuses, counts, readyIds, queueIds, removedInData } = useMemo(() => {
    const sorted = sortDrafts(drafts, filters.sort, DEFAULT_SORT_DIRECTION[filters.sort]);
    const present = sorted.filter((draft) => !removedIds.has(draft.$id));
    const statusMap = new Map<string, DraftStatus>();
    const tally: DraftStatusCounts = { all: present.length, ready: 0, pastDate: 0, missing: 0 };
    const ready: string[] = [];
    const queue: string[] = [];

    for (const draft of present) {
      const status = getDraftStatus(draft, now);
      statusMap.set(draft.$id, status);
      if (status.kind === 'ready') {
        tally.ready += 1;
        ready.push(draft.$id);
      } else if (status.kind === 'pastDate') {
        tally.pastDate += 1;
        queue.push(draft.$id);
      } else {
        tally.missing += 1;
        queue.push(draft.$id);
      }
    }

    const visible =
      statusFilter === 'all'
        ? present
        : present.filter((draft) => statusMap.get(draft.$id)?.kind === statusFilter);

    return {
      visibleDrafts: visible,
      statuses: statusMap,
      counts: tally,
      readyIds: ready,
      queueIds: queue,
      removedInData: sorted.length - present.length,
    };
  }, [drafts, removedIds, now, filters.sort, statusFilter]);

  const refreshAll = useCallback(() => {
    openSwipeableRef.current?.close();
    openSwipeableRef.current = null;
    setNow(new Date());
    handleRefresh();
  }, [handleRefresh]);

  const handleSwipeOpen = useCallback((methods: SwipeableMethods | null) => {
    if (openSwipeableRef.current && openSwipeableRef.current !== methods) {
      openSwipeableRef.current.close();
    }
    openSwipeableRef.current = methods;
  }, []);

  const refreshOnFocusRef = useRef(refreshAll);
  useEffect(() => {
    refreshOnFocusRef.current = refreshAll;
  });
  useFocusEffect(
    useCallback(() => {
      if (hasMountedRef.current) {
        refreshOnFocusRef.current();
      } else {
        hasMountedRef.current = true;
      }
    }, [])
  );

  const organizationIds = useMemo(
    () => userOrganizations.map((org) => org.$id),
    [userOrganizations]
  );

  const refreshCountsAndCache = useCallback(
    (alsoGlobalCache: boolean) => {
      refreshUserEventCounts(organizationIds).catch((refreshErr: unknown) =>
        logger.warn('[DraftEvents] Event counts refresh failed', {
          error: refreshErr instanceof Error ? refreshErr.message : String(refreshErr),
        })
      );
      if (alsoGlobalCache) {
        refetchEvents().catch((refreshErr: unknown) =>
          logger.warn('[DraftEvents] Global events refresh failed', {
            error: refreshErr instanceof Error ? refreshErr.message : String(refreshErr),
          })
        );
      }
    },
    [refreshUserEventCounts, refetchEvents, organizationIds]
  );

  const [notice, setNotice] = useState<string | null>(null);

  const duplicatePrompt = useDuplicatePrompt<string>({ isOffline });

  const runPublish = useCallback(
    async (eventId: string, duplicateOverride: boolean) => {
      if (mutationBusyRef.current) return;

      mutationBusyRef.current = true;
      setBusyId(eventId);
      try {
        const report: DuplicateWarningReport = {};
        await publishDraft(eventId, { duplicateOverride, report });
        setRemovedIds((prev) => new Set(prev).add(eventId));
        refreshCountsAndCache(true);
        refreshAll();
        alertWithDuplicateWarning(
          t('common.success'),
          t('drafts.published'),
          report,
          (dup) => router.push(duplicateHref(dup)),
          () => setNotice(t('drafts.published'))
        );
      } catch (err) {
        if (err instanceof EventIncompleteError) {
          const messages = err.fields.length
            ? err.fields.map((field) => t(publishFieldToMessageKey(field)))
            : [t('drafts.issueIncomplete')];
          Alert.alert(t('drafts.publishIssuesTitle'), messages.join('\n'));
        } else if (duplicatePrompt.capture(err, eventId)) {
        } else if (err instanceof EventNotDraftError) {
          setRemovedIds((prev) => new Set(prev).add(eventId));
          refreshCountsAndCache(true);
          refreshAll();
          setNotice(t('drafts.alreadyPublished'));
        } else if ((err as { isRateLimited?: boolean }).isRateLimited) {
          Alert.alert(t('errors.rateLimit.title'), t('errors.rateLimit.message'));
        } else {
          Alert.alert(t('common.error'), (err as Error).message);
        }
      } finally {
        mutationBusyRef.current = false;
        setBusyId(null);
      }
    },
    [refreshCountsAndCache, refreshAll, duplicatePrompt]
  );

  const handlePublish = useCallback(
    async (event: Event) => {
      if (!assertOnlineOrAlert(isOffline)) return;
      if (mutationBusyRef.current) return;

      const issues = getPublishIssues({
        description: event.description,
        categories: event.categories,
        city: event.city,
        street_address: event.street_address,
        start_time: event.start_time,
        end_time: event.end_time,
        all_day: event.all_day,
      });
      if (issues.length > 0) {
        Alert.alert(t('drafts.publishIssuesTitle'), issues.map((i) => t(i.messageKey)).join('\n'));
        return;
      }

      await runPublish(event.$id, false);
    },
    [runPublish, isOffline]
  );

  const sendDelete = useCallback(
    async (event: Event, removed: string[], send: () => Promise<string>) => {
      if (mutationBusyRef.current) return;
      mutationBusyRef.current = true;
      setBusyId(event.$id);
      try {
        const notice = await send();
        setRemovedIds((prev) => {
          const next = new Set(prev);
          removed.forEach((id) => next.add(id));
          return next;
        });
        refreshCountsAndCache(false);
        refreshAll();
        setNotice(notice);
      } catch (err) {
        Alert.alert(t('common.error'), seriesErrorMessage(err, userLanguage));
      } finally {
        mutationBusyRef.current = false;
        setBusyId(null);
      }
    },
    [refreshCountsAndCache, refreshAll, userLanguage]
  );

  const promptSeriesDelete = useCallback(async (event: Event, id: string) => {
    let followingIds: string[] = [];
    try {
      const series = await getSeries(id);
      if (isDraftsOnlyScope(series, event.$id)) {
        const upcoming = upcomingOccurrences(series).map((occurrence) => occurrence.$id);
        followingIds = upcoming.slice(upcoming.indexOf(event.$id));
      }
    } catch (err) {
      logger.warn('[Drafts] Could not load the series of a draft', {
        seriesId: id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    setDeleteScope({ event, seriesId: id, followingIds });
  }, []);

  const handleDeleteScopeConfirm = (scope: SeriesScope) => {
    const prompt = deleteScope;
    confirmOpenRef.current = false;
    setDeleteScope(null);
    if (!prompt) return;
    if (scope === 'following') {
      void sendDelete(prompt.event, prompt.followingIds, async () => {
        const result = await deleteSeriesOccurrences(prompt.seriesId, {
          fromEventId: prompt.event.$id,
        });
        return t('series.messages.deleted', { count: result.deleted });
      });
    } else {
      void sendDelete(prompt.event, [prompt.event.$id], async () => {
        await deleteEvent(prompt.event.$id);
        return t('drafts.deleted');
      });
    }
  };

  const handleDelete = useCallback(
    (event: Event) => {
      if (!assertOnlineOrAlert(isOffline)) return;
      if (mutationBusyRef.current || confirmOpenRef.current) return;
      confirmOpenRef.current = true;
      if (recurringEnabled && event.series_id) {
        void promptSeriesDelete(event, event.series_id);
        return;
      }
      Alert.alert(
        t('drafts.deleteConfirmTitle'),
        t('drafts.deleteConfirmMessage'),
        [
          {
            text: t('common.cancel'),
            style: 'cancel',
            onPress: () => {
              confirmOpenRef.current = false;
            },
          },
          {
            text: t('drafts.delete'),
            style: 'destructive',
            onPress: () => {
              confirmOpenRef.current = false;
              void sendDelete(event, [event.$id], async () => {
                await deleteEvent(event.$id);
                return t('drafts.deleted');
              });
            },
          },
        ],
        {
          cancelable: true,
          onDismiss: () => {
            confirmOpenRef.current = false;
          },
        }
      );
    },
    [sendDelete, promptSeriesDelete, recurringEnabled, isOffline]
  );

  const { running: batchRunning, progressLabel, run: runBatch } = useBatchPublish();

  const handlePublishAll = useCallback(() => {
    if (!assertOnlineOrAlert(isOffline)) return;
    if (batchRunning || mutationBusyRef.current || readyIds.length === 0) return;

    Alert.alert(
      t('drafts.batchConfirmTitle', { count: readyIds.length }),
      t('drafts.batchConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('drafts.batchPublishAll'),
          onPress: async () => {
            const result = await runBatch(readyIds);
            if (result.publishedIds.length > 0) {
              setRemovedIds((prev) => {
                const next = new Set(prev);
                result.publishedIds.forEach((id) => next.add(id));
                return next;
              });
              refreshCountsAndCache(true);
            }
            refreshAll();

            const summary = t('drafts.batchResult', {
              published: result.publishedIds.length,
              total: result.attempted,
            });
            const tail =
              result.reason === 'rateLimited'
                ? `\n${t('drafts.batchStoppedRateLimit')}`
                : result.reason === 'backgrounded'
                  ? `\n${t('drafts.batchStoppedBackground')}`
                  : '';
            Alert.alert(t('common.success'), `${summary}${tail}`);
          },
        },
      ]
    );
  }, [isOffline, batchRunning, readyIds, runBatch, refreshCountsAndCache, refreshAll]);

  const {
    running: deleteRunning,
    progressLabel: deleteProgress,
    run: runDelete,
  } = useBatchDelete();

  const handleRemovePastDrafts = useCallback(() => {
    if (!assertOnlineOrAlert(isOffline)) return;
    if (batchRunning || deleteRunning || mutationBusyRef.current) return;

    const confirmAndRun = async () => {
      let targets: string[];
      try {
        const response = await getDraftEventsForOrganizations(organizationIds, {
          limit: API_LIMITS.EVENTS_MAX,
        });
        const clock = new Date();
        targets = response.events
          .filter((event) => getDraftStatus(event, clock).kind === 'pastDate')
          .map((event) => event.$id);
      } catch (err) {
        Alert.alert(t('common.error'), (err as Error).message);
        return;
      }

      if (targets.length === 0) {
        setNotice(t('drafts.batchDeleteNone'));
        refreshAll();
        return;
      }

      const capped = targets.length > BATCH_PUBLISH_CAP;
      const message = capped
        ? `${t('drafts.batchDeleteConfirmMessage')}\n\n${t('drafts.batchCappedNotice', {
            count: BATCH_PUBLISH_CAP,
          })}`
        : t('drafts.batchDeleteConfirmMessage');

      Alert.alert(t('drafts.batchDeleteConfirmTitle', { count: targets.length }), message, [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('drafts.batchDeleteConfirmCta'),
          style: 'destructive',
          onPress: async () => {
            const result = await runDelete(targets);
            if (result.deletedIds.length > 0) {
              setRemovedIds((prev) => {
                const next = new Set(prev);
                result.deletedIds.forEach((id) => next.add(id));
                return next;
              });
              refreshCountsAndCache(false);
            }
            refreshAll();

            const summary = t('drafts.batchDeleteResult', {
              deleted: result.deletedIds.length,
              total: result.attempted,
            });
            const tail =
              result.reason === 'rateLimited'
                ? `\n${t('drafts.batchStoppedRateLimit')}`
                : result.reason === 'backgrounded'
                  ? `\n${t('drafts.batchStoppedBackground')}`
                  : '';
            Alert.alert(t('common.success'), `${summary}${tail}`);
          },
        },
      ]);
    };

    void confirmAndRun();
  }, [
    isOffline,
    batchRunning,
    deleteRunning,
    organizationIds,
    runDelete,
    refreshCountsAndCache,
    refreshAll,
  ]);

  const [showSwipeHint, setShowSwipeHint] = useState(false);
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEYS.DRAFT_SWIPE_HINT_SEEN)
      .then((seen) => {
        if (!cancelled && !seen) setShowSwipeHint(true);
      })
      .catch((err) =>
        logger.warn('[DraftEvents] Could not read the swipe-hint flag', {
          error: err instanceof Error ? err.message : String(err),
        })
      );
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSwipeHintDone = useCallback(() => {
    setShowSwipeHint(false);
    AsyncStorage.setItem(STORAGE_KEYS.DRAFT_SWIPE_HINT_SEEN, '1').catch((err) =>
      logger.warn('[DraftEvents] Could not persist the swipe-hint flag', {
        error: err instanceof Error ? err.message : String(err),
      })
    );
  }, []);

  const handleEdit = useCallback((event: Event) => {
    router.push(DynamicRoutes.draftEdit(event.$id));
  }, []);

  const renderItem = useCallback(
    ({ item, index }: { item: Event; index: number }) => {
      const editedParts = getEditedAgoParts(item, now);
      const status = statuses.get(item.$id) ?? getDraftStatus(item, now);
      return (
        <DraftListRow
          event={item}
          status={status}
          editedLabel={editedParts ? t(editedParts.key, { count: editedParts.count }) : ''}
          userLanguage={userLanguage}
          now={now}
          onEdit={handleEdit}
          onPublish={handlePublish}
          onDelete={handleDelete}
          busy={busyId !== null || batchRunning || deleteRunning}
          onSwipeOpen={handleSwipeOpen}
          demoSwipe={showSwipeHint && index === 0 && status.kind === 'ready'}
          onDemoSwipeDone={handleSwipeHintDone}
        />
      );
    },
    [
      now,
      statuses,
      userLanguage,
      handleEdit,
      handlePublish,
      handleDelete,
      handleSwipeOpen,
      busyId,
      batchRunning,
      deleteRunning,
      showSwipeHint,
      handleSwipeHintDone,
    ]
  );

  const keyExtractor = useCallback((item: Event) => item.$id, []);

  const renderFooter = useCallback(() => {
    return (
      <>
        {loadingMore && (
          <View style={styles.footerLoader}>
            <ActivityIndicator size="small" color={themeColors.tint} />
          </View>
        )}
        {visibleDrafts.length > 0 && (
          <ThemedText style={[styles.sortHint, { color: themeColors.subtleText }]}>
            {t('drafts.swipeHint')}
          </ThemedText>
        )}
      </>
    );
  }, [loadingMore, visibleDrafts.length, themeColors]);

  if (!authLoading && !isLogged) {
    return <Redirect href="/(tabs)/(more)/more" />;
  }

  const showLoading = authLoading || loading;
  const filterRefetchInFlight = fetching && !refreshing;
  const isEmpty = !showLoading && !error && !filterRefetchInFlight && visibleDrafts.length === 0;

  const displayTotal = Math.max(total - removedInData, 0);
  const subtitle = hasActiveFilters
    ? t('drafts.filteredCount', { count: visibleDrafts.length })
    : displayTotal > 0
      ? `${t('drafts.draftCount', { count: displayTotal })} · ${t('drafts.onlyVisibleToYou', { count: displayTotal })}`
      : t('drafts.draftCount', { count: 0 });

  const showControls =
    !showLoading && !error && (counts.all > 0 || hasActiveFilters || filterRefetchInFlight);

  const showPublishRow = counts.ready > 0 && (statusFilter === 'all' || statusFilter === 'ready');
  const showRemovePastRow = counts.pastDate > 0;
  const showBatchBar = !showLoading && !error && (showPublishRow || showRemovePastRow);

  const showTriageEntry =
    !showLoading &&
    !error &&
    queueIds.length > 0 &&
    visibleDrafts.length > 0 &&
    statusFilter !== 'ready' &&
    !dataFiltersActive;

  return (
    <ThemedView style={styles.wrapper}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <ThemedView style={styles.container}>
          <BrandHeader
            title={t('more.drafts')}
            subtitle={!showLoading && !error ? subtitle : undefined}
            onCreatePress={
              counts.all > 0 ? () => router.push(Routes.CREATE_EVENT_OPTIONS) : undefined
            }
          />

          {showControls && (
            <DraftListControls
              key={controlsVersion}
              initialSearch={search}
              onSearch={setSearch}
              totalCount={displayTotal}
              filtersActive={sheetFiltersActive}
              onOpenFilters={() => setFiltersSheetOpen(true)}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              counts={counts}
            />
          )}

          {showLoading ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={error} />
          ) : (
            <FlatList
              data={visibleDrafts}
              renderItem={renderItem}
              keyExtractor={keyExtractor}
              contentContainerStyle={[
                styles.listContent,
                showBatchBar && {
                  paddingBottom:
                    LIST_BOTTOM_PADDING +
                    BATCH_BAR_CLEARANCE +
                    (showPublishRow && showRemovePastRow ? BATCH_BAR_ROW_CLEARANCE : 0),
                },
              ]}
              showsVerticalScrollIndicator={false}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              windowSize={11}
              updateCellsBatchingPeriod={50}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={refreshAll}
                  tintColor={themeColors.tint}
                />
              }
              onEndReached={handleEndReached}
              onEndReachedThreshold={0.3}
              ListHeaderComponent={
                showTriageEntry ? (
                  <TriageEntryCard
                    queueCount={queueIds.length}
                    pastCount={counts.pastDate}
                    readyCount={counts.ready}
                    onStartTriage={() => router.push(Routes.DRAFT_TRIAGE)}
                    onPublishReady={showPublishRow ? handlePublishAll : undefined}
                  />
                ) : undefined
              }
              ListFooterComponent={renderFooter}
              ListEmptyComponent={
                !isEmpty ? undefined : hasActiveFilters ? (
                  <DashedEmptyState
                    icon="magnifyingglass"
                    iconSize={32}
                    title={t('drafts.noResultsTitle')}
                    helper={t('drafts.noResultsHelp')}
                    ctaLabel={t('drafts.clearFilters')}
                    onCtaPress={clearFilters}
                  />
                ) : (
                  <DashedEmptyState
                    icon="pencil"
                    iconSize={32}
                    title={t('drafts.emptyTitle')}
                    helper={t('drafts.emptyHelp')}
                    ctaLabel={`+ ${t('more.createNewEvent')}`}
                    onCtaPress={() => router.push(Routes.CREATE_EVENT_OPTIONS)}
                  />
                )
              }
            />
          )}

          {showBatchBar && (
            <DraftBatchBar
              readyCount={showPublishRow ? counts.ready : 0}
              onPublishAll={handlePublishAll}
              pastCount={showRemovePastRow ? counts.pastDate : 0}
              onRemovePast={handleRemovePastDrafts}
              running={batchRunning || deleteRunning}
              progressLabel={progressLabel ?? deleteProgress ?? undefined}
            />
          )}

          <Toast
            visible={notice !== null}
            title={notice ?? ''}
            icon="checkmark"
            iconColor={themeColors.live}
            durationMs={3200}
            onTimeout={() => setNotice(null)}
            bottom={BATCH_BAR_BOTTOM_OFFSET + (showBatchBar ? 65 : 17)}
            testID="draft-notice-toast"
          />

          <DraftFiltersSheet
            visible={filtersSheetOpen}
            onClose={() => setFiltersSheetOpen(false)}
            filters={filters}
            onApply={setFilters}
          />

          <DuplicateEventModal
            mode="publish"
            locale={userLanguage}
            {...duplicatePrompt.modalProps((eventId) => runPublish(eventId, true))}
          />

          <SeriesScopeDialog
            visible={deleteScope !== null}
            title={t('series.dialogs.deleteScopeTitle')}
            message={t('series.dialogs.deleteScopeBody')}
            followingDisabledReason={
              deleteScope?.followingIds.length
                ? undefined
                : t('series.dialogs.deleteFollowingLocked')
            }
            dismissLabel={t('common.cancel')}
            onDismiss={() => {
              confirmOpenRef.current = false;
              setDeleteScope(null);
            }}
            confirmLabel={t('drafts.delete')}
            onConfirm={handleDeleteScopeConfirm}
            destructive
            testID="series-delete-scope"
          />
        </ThemedView>
      </SafeAreaView>
    </ThemedView>
  );
}

const LIST_BOTTOM_PADDING = Spacing['3xl'] + Spacing.bottomTabOffset;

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
  listContent: {
    paddingTop: Spacing.xs,
    paddingBottom: LIST_BOTTOM_PADDING,
    flexGrow: 1,
  },
  sortHint: {
    fontSize: Typography.sizes.xs,
    lineHeight: 18,
    textAlign: 'center',
    paddingTop: 10,
    paddingHorizontal: 40,
  },
  footerLoader: {
    paddingVertical: Spacing.lg,
    alignItems: 'center',
  },
});
