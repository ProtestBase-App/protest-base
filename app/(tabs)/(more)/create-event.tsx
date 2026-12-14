import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { StyleSheet, Alert, TouchableOpacity, BackHandler, View } from 'react-native';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { router, Link, Redirect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { EventFormShell } from '@/components/event-form/EventFormShell';
import { FormByline } from '@/components/event-form/FormByline';
import { ImportReviewBanner } from '@/components/event-form/ImportReviewBanner';
import { OwnerCoOrganizerQuestion } from '@/components/event-form/OwnerCoOrganizerQuestion';
import { EVENT_FORM_SHELL } from '@/constants/EventFormFlags';
import { FormFieldAnchor, FormScreenScaffold } from '@/components/FormScreenScaffold';
import { FormIssueSummary } from '@/components/FormIssueSummary';

import {
  createEventBackend,
  createDraftEvent,
  getEventByIdBackend,
} from '@/services/event.service';
import { getInstagramImport, InstagramImportError } from '@/services/instagramImport.service';
import { getTemplate } from '@/services/template.service';
import { saveEventDraft, getEventDraft, clearEventDraft } from '@/services/localStorageService';
import CustomButton from '@/components/CustomButton';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { BrandLoader } from '@/components/ui/loaders/BrandLoader';
import { useGlobalContext } from '@/context/GlobalProvider';
import { usePostalCodes } from '@/context/PostalCodeProvider';
import { useUserFeatures } from '@/context/UserFeaturesProvider';
import { usePlatformOrganization, useUserOrganizations } from '@/context/UserOrganizationsProvider';
import { useConnectivity } from '@/context/ConnectivityProvider';
import {
  useRecurringEventsEnabled,
  useTitleOnlyDraftsEnabled,
} from '@/context/VersionCheckProvider';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useDuplicatePrompt } from '@/hooks/useDuplicatePrompt';
import { useEventFormValidation } from '@/hooks/useEventFormValidation';
import { useFormAutosave } from '@/hooks/useFormAutosave';
import { getThemeColors } from '@/utils/themeColors';
import EventForm from '@/components/EventForm';
import DuplicateEventModal from '@/components/DuplicateEventModal';
import { OrganizationPicker } from '@/components/OrganizationPicker';
import type { FormState } from '@/types/eventForm.types';
import type { CreateEventRequest, PickedImage } from '@/types/event.types';
import type { CreateEventReport, RepeatFormState } from '@/types/eventSeries.types';
import type { ParsedEventTemplate } from '@/types/template.types';
import { IconSizes, Spacing, Typography } from '@/constants/DesignTokens';
import { Routes, DynamicRoutes } from '@/constants/Routes';
import { alertWithDuplicateWarning, duplicateHref } from '@/utils/duplicateEvents';
import { buildEventRequest, createBlankForm } from '@/utils/eventFormData';
import { keepExistingImages } from '@/utils/localImages';
import { templateStartFromEvent } from '@/utils/templateUtils';
import { stillNeededFields, validateEventForm } from '@/utils/eventFormValidation';
import { t } from '@/utils/i18n';
import { importMarks, importToFormStart, type ImportFormStart } from '@/utils/instagramImport';
import { logger } from '@/utils/logger';
import { assertOnlineOrAlert } from '@/utils/offlineGuard';
import { toPostalCodeString } from '@/utils/eventLocation';
import { buildRecurrenceRule, isRepeating, seriesErrorMessage } from '@/utils/recurrence';
import { compareStrings } from '@/utils/compareStrings';

const areArraysEqual = (arr1: string[] | undefined, arr2: string[] | undefined): boolean => {
  const a = arr1 || [];
  const b = arr2 || [];

  if (a.length !== b.length) return false;

  const sortedA = [...a].sort(compareStrings);
  const sortedB = [...b].sort(compareStrings);

  return sortedA.every((val, idx) => val === sortedB[idx]);
};

const areImageListsEqual = (a: FormState['images'], b: FormState['images']): boolean =>
  a.length === b.length && a.every((img, idx) => img === b[idx]);

const migrateDraftFormState = (saved: FormState & { image?: unknown }): FormState => {
  const withCoords: FormState = {
    ...saved,
    geocod_lat: saved.geocod_lat ?? null,
    geocod_lng: saved.geocod_lng ?? null,
  };
  if (Array.isArray(withCoords.images)) return withCoords;
  const legacy = saved.image;
  return {
    ...withCoords,
    images: legacy && typeof legacy === 'object' ? [legacy as PickedImage] : [],
  };
};

type TemplateStart = Pick<ParsedEventTemplate, 'event_data' | 'image_urls'> & { name?: string };

const applyTemplate = (prevForm: FormState, template: TemplateStart): FormState => {
  const eventData = template.event_data;
  return {
    ...prevForm,
    organization_id:
      eventData.organization_id !== undefined
        ? eventData.organization_id
        : prevForm.organization_id,
    images: template.image_urls?.length ? template.image_urls : prevForm.images,
    title: eventData.title !== undefined ? eventData.title : prevForm.title,
    description: eventData.description !== undefined ? eventData.description : prevForm.description,
    street_address:
      eventData.street_address !== undefined ? eventData.street_address : prevForm.street_address,
    city: eventData.city !== undefined ? eventData.city : prevForm.city,
    region: eventData.region !== undefined ? eventData.region : prevForm.region,
    country: eventData.country !== undefined ? eventData.country : prevForm.country,
    postal_code: toPostalCodeString(eventData.postal_code) ?? prevForm.postal_code,
    website_url: eventData.website_url !== undefined ? eventData.website_url : prevForm.website_url,
    categories: Array.isArray(eventData.categories)
      ? eventData.categories.join(',')
      : eventData.categories !== undefined
        ? eventData.categories
        : prevForm.categories,
    disclaimer: eventData.disclaimer !== undefined ? eventData.disclaimer : prevForm.disclaimer,
    co_organizers: eventData.co_organizers ?? prevForm.co_organizers,
    help_needed: eventData.help_needed ?? prevForm.help_needed,
    help_description:
      eventData.help_description !== undefined
        ? eventData.help_description
        : prevForm.help_description,
  };
};

const hasFormChanges = (current: FormState, initial: FormState): boolean => {
  return (
    current.organization_id !== initial.organization_id ||
    current.title !== initial.title ||
    current.description !== initial.description ||
    !areImageListsEqual(current.images, initial.images) ||
    current.street_address !== initial.street_address ||
    current.city !== initial.city ||
    current.region !== initial.region ||
    current.country !== initial.country ||
    current.start_time !== initial.start_time ||
    current.end_time !== initial.end_time ||
    (current.all_day ?? false) !== (initial.all_day ?? false) ||
    current.website_url !== initial.website_url ||
    current.categories !== initial.categories ||
    current.disclaimer !== initial.disclaimer ||
    current.postal_code !== initial.postal_code ||
    !areArraysEqual(current.co_organizers, initial.co_organizers) ||
    current.help_needed !== initial.help_needed ||
    current.help_description !== initial.help_description ||
    (current.owner_is_co_organizer ?? false) !== (initial.owner_is_co_organizer ?? false) ||
    isRepeating(current.repeat)
  );
};

export default function CreateEventModal() {
  const {
    user,
    loading,
    isLogged,
    userLanguage,
    refreshUserEventCounts,
    refetchEvents,
    upsertEventInCache,
  } = useGlobalContext();
  const {
    selectedOrganizationId,
    hasOrganizations,
    userOrganizations,
    loading: userOrgsLoading,
  } = useUserOrganizations();
  const { isOffline } = useConnectivity();
  const recurringEnabled = useRecurringEventsEnabled();
  const titleOnlyDrafts = useTitleOnlyDraftsEnabled();
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const isPresented = router.canGoBack();
  const params = useLocalSearchParams<{
    templateId?: string;
    fromEventId?: string;
    resume?: string;
    source?: string;
    importId?: string;
    occurrence?: string;
  }>();

  const [isSubmitting, setSubmitting] = useState(false);
  const [isSavingDraft, setSavingDraft] = useState(false);
  const isSending = isSubmitting || isSavingDraft;
  const [isLoadingTemplate, setIsLoadingTemplate] = useState(false);
  const [isResuming, setIsResuming] = useState(params.resume === '1');
  const [publishCheckOpen, setPublishCheckOpen] = useState(false);
  const [startingTemplate, setStartingTemplate] = useState<TemplateStart | null>(null);
  const { instagramImport: importAccess } = useUserFeatures();
  const [importId] = useState(() => (importAccess === null ? undefined : params.importId));
  const [isLoadingImport, setIsLoadingImport] = useState(!!importId);
  const [importAttempt, setImportAttempt] = useState(0);
  const [importStart, setImportStart] = useState<ImportFormStart | null>(null);
  const [importChecked, setImportChecked] = useState(false);
  const { franceEnabled } = usePostalCodes();
  const franceEnabledRef = useRef(franceEnabled);
  useEffect(() => {
    franceEnabledRef.current = franceEnabled;
  }, [franceEnabled]);

  const duplicatePrompt = useDuplicatePrompt<'event' | 'draft'>({ isOffline });

  const [form, setForm] = useState<FormState>(() =>
    createBlankForm({ organizer_name: user?.name || '' })
  );
  const platformOrganization = usePlatformOrganization(
    form.organization_id || selectedOrganizationId
  );

  const initialFormState = useMemo<FormState>(() => {
    const blankForm = createBlankForm({
      organization_id: selectedOrganizationId || '',
      organizer_name: user?.name || '',
    });
    return startingTemplate ? applyTemplate(blankForm, startingTemplate) : blankForm;
  }, [user?.name, selectedOrganizationId, startingTemplate]);

  useEffect(() => {
    if (selectedOrganizationId && !form.organization_id) {
      setForm((prev) => ({ ...prev, organization_id: selectedOrganizationId }));
    }
  }, [selectedOrganizationId, form.organization_id]);

  const formHasChanges = useMemo(
    () => hasFormChanges(form, initialFormState),
    [form, initialFormState]
  );

  const draftCheckedRef = useRef(false);

  const scrollViewRef = useRef<KeyboardAwareScrollViewRef>(null);

  const handleCloseAttempt = useCallback(() => {
    if (isSending) return;

    if (!formHasChanges) {
      router.back();
      return;
    }

    Alert.alert(t('draft.closeTitle'), t('draft.closeMessage'), [
      {
        text: t('draft.discard'),
        style: 'destructive',
        onPress: async () => {
          await clearEventDraft();
          router.back();
        },
      },
      {
        text: t('draft.saveDraft'),
        onPress: async () => {
          await saveEventDraft(form);
          router.back();
        },
      },
      {
        text: t('draft.keepEditing'),
        style: 'cancel',
      },
    ]);
  }, [form, formHasChanges, isSending]);

  useEffect(() => {
    if (params.resume !== '1' || draftCheckedRef.current || loading) return;
    draftCheckedRef.current = true;

    const resumeDraft = async () => {
      try {
        const draft = await getEventDraft();
        if (!draft) return;
        const saved = migrateDraftFormState(draft.formData);
        const images = keepExistingImages(saved.images);
        setForm({ ...saved, images });
        if (images.length < saved.images.length) {
          Alert.alert(t('draft.photosMissingTitle'), t('draft.photosMissingMessage'));
        }
      } catch (error) {
        logger.warn('Failed to resume draft', {
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        setIsResuming(false);
      }
    };

    void resumeDraft();
  }, [loading, params.resume]);

  useFormAutosave({
    value: form,
    enabled: formHasChanges && !isResuming,
    save: saveEventDraft,
  });

  useEffect(() => {
    if (EVENT_FORM_SHELL.createEvent) return;

    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      handleCloseAttempt();
      return true;
    });

    return () => backHandler.remove();
  }, [handleCloseAttempt]);

  useEffect(() => {
    const { templateId, fromEventId } = params;
    if (!templateId && !fromEventId) return;

    const loadStart = async () => {
      setIsLoadingTemplate(true);
      try {
        const start = templateId
          ? await getTemplate(templateId)
          : templateStartFromEvent(await getEventByIdBackend(fromEventId as string));
        setForm((prevForm) => applyTemplate(prevForm, start));
        setStartingTemplate(start);
      } catch (error) {
        logger.warn('Failed to load what the form starts from', {
          templateId,
          fromEventId,
          error: error instanceof Error ? error.message : String(error),
        });
        Alert.alert(t('createEvent.templateError'), t('createEvent.templateErrorMessage'), [
          { text: t('common.ok') },
        ]);
      } finally {
        setIsLoadingTemplate(false);
      }
    };

    void loadStart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.templateId, params.fromEventId]);

  const importOccurrence = params.occurrence;
  useEffect(() => {
    if (!importId) return;

    let active = true;
    const loadImport = async () => {
      setIsLoadingImport(true);
      try {
        const { view } = await getInstagramImport(importId);
        if (!active) return;
        if (view.status !== 'done') throw new InstagramImportError('not_found');
        const start = importToFormStart(
          view.result,
          importOccurrence === undefined ? null : Number(importOccurrence),
          { franceEnabled: franceEnabledRef.current }
        );
        setForm((prevForm) => ({ ...prevForm, ...start.values }));
        setImportStart(start);
        setIsLoadingImport(false);
      } catch (error) {
        if (!active) return;
        const kind = error instanceof InstagramImportError ? error.kind : 'unknown';
        logger.warn('Failed to load the imported details', { kind });
        const gone = kind === 'not_found';
        const message = gone
          ? t('instagramImport.expired')
          : kind === 'rate_limited'
            ? t('errors.rateLimit.message')
            : kind === 'network'
              ? t('errors.network')
              : kind === 'timeout'
                ? t('errors.timeout')
                : t('errors.generic');
        Alert.alert(
          t('common.error'),
          message,
          gone
            ? [{ text: t('common.ok'), onPress: () => router.back() }]
            : [
                { text: t('common.back'), style: 'cancel', onPress: () => router.back() },
                {
                  text: t('common.tryAgain'),
                  onPress: () => setImportAttempt((attempt) => attempt + 1),
                },
              ],
          { cancelable: false }
        );
      }
    };

    void loadImport();
    return () => {
      active = false;
    };
  }, [importId, importOccurrence, importAttempt]);

  const handleBackPress = () => {
    handleCloseAttempt();
  };

  const activeRepeat = (): RepeatFormState | null =>
    recurringEnabled && isRepeating(form.repeat) ? form.repeat : null;

  const validation = useEventFormValidation((intent) =>
    validateEventForm(form, {
      intent,
      organizationId: form.organization_id || selectedOrganizationId || '',
      repeat: activeRepeat(),
      requireDraftContent: !titleOnlyDrafts,
    })
  );

  const submit = async () => {
    if (!assertOnlineOrAlert(isOffline)) return;
    if (!validation.check('publish')) return;

    if (EVENT_FORM_SHELL.createEvent) {
      setPublishCheckOpen(true);
    } else {
      await runCreateEvent(false);
    }
  };

  const runCreateEvent = async (duplicateOverride: boolean) => {
    const repeat = activeRepeat();
    const rule = repeat ? buildRecurrenceRule(repeat).rule : null;
    if (repeat && !rule) return;

    setSubmitting(true);
    try {
      const report: CreateEventReport = {};

      const resultCreateEvent = await createEventBackend(
        buildEventRequest(
          form,
          form.organization_id || selectedOrganizationId || '',
          rule,
          !!platformOrganization
        ) as CreateEventRequest,
        { duplicateOverride, report }
      );

      await clearEventDraft();

      const orgIds = userOrganizations.map((org) => org.$id);
      void refreshUserEventCounts(orgIds);

      upsertEventInCache(resultCreateEvent);
      if (report.series) {
        refetchEvents().catch((refreshErr) => {
          logger.warn('Global events cache refresh failed', { error: refreshErr });
        });
      }

      router.replace(DynamicRoutes.event(resultCreateEvent.$id, { isCreated: true }));

      alertWithDuplicateWarning(
        t('common.success'),
        report.series
          ? t('series.messages.created', { count: report.series.occurrence_count })
          : t('alerts.eventCreated'),
        report,
        (duplicate) => router.push(duplicateHref(duplicate)),
        undefined,
        userLanguage
      );
    } catch (error) {
      if (duplicatePrompt.capture(error, 'event')) return;
      const errorMessage = rule
        ? seriesErrorMessage(error, userLanguage)
        : error instanceof Error
          ? error.message
          : String(error);
      Alert.alert(t('common.error'), errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  const submitDraft = async () => {
    if (!assertOnlineOrAlert(isOffline)) return;
    if (!validation.check('saveDraft')) return;
    await runCreateDraft(false);
  };

  const runCreateDraft = async (duplicateOverride: boolean) => {
    const repeat = activeRepeat();
    const rule = repeat ? buildRecurrenceRule(repeat).rule : null;
    if (repeat && !rule) return;

    setSavingDraft(true);
    try {
      const report: CreateEventReport = {};

      await createDraftEvent(
        buildEventRequest(
          form,
          form.organization_id || selectedOrganizationId || '',
          rule,
          !!platformOrganization
        ),
        { duplicateOverride, report }
      );

      await clearEventDraft();

      const orgIds = userOrganizations.map((org) => org.$id);
      void refreshUserEventCounts(orgIds);

      router.replace(Routes.DRAFT_EVENTS);
      alertWithDuplicateWarning(
        t('common.success'),
        report.series
          ? t('series.messages.draftsCreated', { count: report.series.occurrence_count })
          : t('drafts.savedConfirmation'),
        report,
        (duplicate) => router.push(duplicateHref(duplicate)),
        undefined,
        userLanguage
      );
    } catch (error) {
      if (duplicatePrompt.capture(error, 'draft')) return;
      const errorMessage = rule
        ? seriesErrorMessage(error, userLanguage)
        : error instanceof Error
          ? error.message
          : String(error);
      Alert.alert(t('common.error'), errorMessage);
    } finally {
      setSavingDraft(false);
    }
  };

  if (!loading && !isLogged) {
    return <Redirect href="/(tabs)/(more)/more" />;
  }

  if (!loading && !userOrgsLoading && isLogged && !hasOrganizations) {
    return <Redirect href="/(tabs)/(more)/become-organizer?from=create-event" />;
  }

  if (isLoadingTemplate || isLoadingImport || isResuming || userOrgsLoading) {
    return (
      <ThemedView style={styles.splashContainer}>
        <BrandLoader />
        {isLoadingTemplate && (
          <ThemedText style={styles.loadingText}>{t('templates.loadingTemplate')}</ThemedText>
        )}
        {isLoadingImport && (
          <ThemedText style={styles.loadingText}>{t('instagramImport.loading')}</ThemedText>
        )}
        {isResuming && (
          <ThemedText style={styles.loadingText}>{t('draft.checkingDraft')}</ThemedText>
        )}
      </ThemedView>
    );
  }

  if (EVENT_FORM_SHELL.createEvent) {
    const onlyDateLeft =
      !!startingTemplate && stillNeededFields(form, 'create', activeRepeat()).join() === 'date';
    const noImportedDate = !!importStart && !form.start_time && !activeRepeat();
    const marks = importStart && !importChecked ? importMarks(importStart, form) : null;

    return (
      <>
        <EventFormShell
          kind="create"
          form={form}
          setForm={setForm}
          validation={validation}
          userLanguage={userLanguage}
          inSheet
          busy={isSending}
          isAllDay={form.all_day === true}
          showRepeat={recurringEnabled}
          scrollViewRef={scrollViewRef}
          closeLabel={t('createEvent.closeAccessibilityLabel')}
          onBack={() => {
            handleCloseAttempt();
            return true;
          }}
          intro={
            importStart ? (
              <ImportReviewBanner
                review={{
                  ...importStart.review,
                  noImage: importStart.review.noImage && form.images.length === 0,
                }}
                unverified={marks?.fields ?? []}
                dismissed={importChecked}
                onDismiss={() => setImportChecked(true)}
              />
            ) : (
              !!startingTemplate?.name && (
                <View style={styles.fromTemplate}>
                  <IconSymbol
                    name="doc.on.doc"
                    size={IconSizes.xs}
                    color={themeColors.secondaryText}
                  />
                  <ThemedText
                    style={[styles.fromTemplateText, { color: themeColors.secondaryText }]}
                  >
                    {t('createEvent.fromTemplate', { name: startingTemplate.name })}
                  </ThemedText>
                </View>
              )
            )
          }
          byline={
            <>
              <FormFieldAnchor field="organization">
                <OrganizationPicker
                  value={form.organization_id || selectedOrganizationId || undefined}
                  onValueChange={(id) => setForm({ ...form, organization_id: id })}
                  error={!!validation.errors.organization}
                  errorMessage={validation.errors.organization}
                />
              </FormFieldAnchor>
              {userOrganizations.length === 1 && <FormByline name={userOrganizations[0].Name} />}
              {platformOrganization && (
                <OwnerCoOrganizerQuestion
                  organizationName={platformOrganization.Name}
                  value={form.owner_is_co_organizer ?? false}
                  onChange={(value) =>
                    setForm((prev) => ({ ...prev, owner_is_co_organizer: value }))
                  }
                />
              )}
            </>
          }
          whenPrompt={
            onlyDateLeft
              ? {
                  title: t('createEvent.pickTheDate'),
                  subtitle: t('createEvent.onlyThingLeft'),
                }
              : noImportedDate
                ? {
                    title: t('createEvent.pickTheDate'),
                    subtitle: t('instagramImport.noDate'),
                  }
                : undefined
          }
          highlightWhen={onlyDateLeft || noImportedDate}
          rowNotes={
            marks
              ? {
                  when: marks.when ? t('instagramImport.rowCheck') : undefined,
                  where: marks.where
                    ? t('instagramImport.rowCheck')
                    : marks.needsCountry
                      ? t('instagramImport.rowPickCountry')
                      : undefined,
                }
              : undefined
          }
          publishCheck={{
            open: publishCheckOpen,
            onConfirm: () => {
              setPublishCheckOpen(false);
              void runCreateEvent(false);
            },
            onClose: () => setPublishCheckOpen(false),
          }}
          footer={
            <>
              <CustomButton
                testID="btn-create-event-draft"
                title={isSavingDraft ? t('common.saving') : t('createEvent.saveAsDraft')}
                handlePress={submitDraft}
                pill
                containerStyles={[
                  styles.buttonDraft,
                  {
                    backgroundColor: themeColors.buttonSecondaryBackground,
                    borderColor: themeColors.buttonSecondaryBorder,
                  },
                ]}
                textStyles={{ color: themeColors.text }}
                isLoading={isSending}
              />
              <CustomButton
                testID="btn-create-event-submit"
                title={isSubmitting ? t('common.publishing') : t('createEvent.publish')}
                handlePress={submit}
                pill
                containerStyles={styles.button}
                isLoading={isSending}
              />
            </>
          }
        />
        <DuplicateEventModal
          mode="create"
          locale={userLanguage}
          {...duplicatePrompt.modalProps((submitted) =>
            submitted === 'draft' ? runCreateDraft(true) : runCreateEvent(true)
          )}
        />
        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      </>
    );
  }

  return (
    <>
      <FormScreenScaffold
        scrollViewRef={scrollViewRef}
        inSheet
        footer={
          <ThemedView style={[styles.footer, { borderTopColor: themeColors.border }]}>
            <CustomButton
              testID="btn-create-event-draft"
              title={isSavingDraft ? t('common.saving') : t('createEvent.saveAsDraft')}
              handlePress={submitDraft}
              containerStyles={[
                styles.buttonDraft,
                {
                  backgroundColor: themeColors.buttonSecondaryBackground,
                  borderColor: themeColors.buttonSecondaryBorder,
                },
              ]}
              textStyles={{ color: themeColors.text }}
              isLoading={isSending}
            />
            <CustomButton
              testID="btn-create-event-submit"
              title={isSubmitting ? t('common.publishing') : t('createEvent.publish')}
              handlePress={submit}
              containerStyles={styles.button}
              isLoading={isSending}
            />
          </ThemedView>
        }
      >
        <ThemedView style={styles.container} pointerEvents={isSending ? 'none' : 'auto'}>
          <ThemedView style={styles.headerRow}>
            <ThemedText type="title" style={styles.titleText}>
              {t('more.createEvent')}
            </ThemedText>
            <TouchableOpacity
              onPress={handleBackPress}
              style={styles.closeButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel={t('createEvent.closeAccessibilityLabel')}
              accessibilityHint={t('a11y.hints.closeScreen')}
              accessibilityRole="button"
            >
              <IconSymbol name="xmark" size={24} color={themeColors.icon} />
            </TouchableOpacity>
          </ThemedView>

          <FormIssueSummary validation={validation} />

          <FormFieldAnchor field="organization">
            <OrganizationPicker
              value={form.organization_id || selectedOrganizationId || undefined}
              onValueChange={(id) => setForm({ ...form, organization_id: id })}
              error={!!validation.errors.organization}
              errorMessage={validation.errors.organization}
            />
          </FormFieldAnchor>

          <EventForm
            form={form}
            setForm={setForm}
            errors={validation.errors}
            userLanguage={userLanguage}
            scrollViewRef={scrollViewRef}
            isAllDay={form.all_day === true}
            showRepeat={recurringEnabled}
          />

          {!isPresented && <Link href="../">{t('common.dismiss')}</Link>}
        </ThemedView>
      </FormScreenScaffold>
      <DuplicateEventModal
        mode="create"
        locale={userLanguage}
        {...duplicatePrompt.modalProps((submitted) =>
          submitted === 'draft' ? runCreateDraft(true) : runCreateEvent(true)
        )}
      />
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    justifyContent: 'flex-start',
    paddingHorizontal: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 32,
    marginBottom: 8,
  },
  titleText: {
    flex: 1,
    marginRight: 16,
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
  },
  button: {
    flex: 1,
    minHeight: 48,
  },
  buttonDraft: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderWidth: 1,
  },
  fromTemplate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  fromTemplateText: {
    flexShrink: 1,
    fontSize: 13,
    fontFamily: Typography.families.medium,
  },
  splashContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: Typography.sizes.sm,
    opacity: 0.7,
  },
});
