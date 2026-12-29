import { EVENT_TEXT_LIMITS, TEMPLATE_LIMITS } from '@/constants/EventConfig';
import type {
  EventFormField,
  EventFormIntent,
  EventFormIssue,
  EventFormKind,
  FormState,
} from '@/types/eventForm.types';
import type { RepeatFormState } from '@/types/eventSeries.types';
import type { TemplateEventData } from '@/types/template.types';
import { parseAsUTC } from '@/utils/eventFormatters';
import { getPublishIssues } from '@/utils/eventPublishReadiness';
import { t } from '@/utils/i18n';
import { buildRecurrenceRule, repeatFieldMessage } from '@/utils/recurrence';

export function isValidEventUrl(url: string): boolean {
  try {
    const urlWithProtocol = url.match(/^https?:\/\//) ? url : `https://${url}`;
    const parsed = new URL(urlWithProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const hostnameParts = parsed.hostname.split('.');
    return hostnameParts.length >= 2 && hostnameParts.every((part) => part.length > 0);
  } catch {
    return false;
  }
}

export function inputMaxLength(limit: number, value: string | null | undefined): number {
  return Math.max(limit, value?.length ?? 0);
}

export function isTemplateDataTooLong(eventData: TemplateEventData): boolean {
  return JSON.stringify(eventData).length > TEMPLATE_LIMITS.eventData;
}

const FIELD_LABEL_KEYS: Record<EventFormField, string> = {
  organization: 'createEvent.organization',
  template_name: 'template.nameLabel',
  title: 'createEvent.title',
  description: 'createEvent.description',
  categories: 'createEvent.category',
  start_time: 'createEvent.startTime',
  end_time: 'createEvent.endTime',
  start_local: 'series.repeat.startTime',
  end_local: 'series.repeat.endTime',
  starts_on: 'series.repeat.startsOn',
  until: 'series.repeat.untilLabel',
  count: 'series.repeat.countLabel',
  website_url: 'createEvent.eventLink',
  help_description: 'createEvent.volunteerRoles',
  disclaimer: 'createEvent.disclaimer',
};

const FORM_ORDER = Object.keys(FIELD_LABEL_KEYS) as EventFormField[];

export interface EventFormCheck {
  intent: EventFormIntent;
  organizationId?: string;
  repeat?: RepeatFormState | null;
  requireDraftContent?: boolean;
  existingDraft?: boolean;
  templateName?: string;
  allDay?: boolean;
  now?: Date;
}

function endsBeforeStart({ start_time, end_time }: FormState): boolean {
  if (!start_time || !end_time) return false;
  return parseAsUTC(end_time).getTime() < parseAsUTC(start_time).getTime();
}

export function validateEventForm(form: FormState, check: EventFormCheck): EventFormIssue[] {
  const {
    intent,
    organizationId,
    repeat,
    requireDraftContent,
    existingDraft,
    templateName,
    allDay = form.all_day === true,
    now,
  } = check;
  const isTemplate = intent === 'saveTemplate';
  const messages = new Map<EventFormField, string>();

  if (organizationId === '') messages.set('organization', t('createEvent.organizationRequired'));

  if (isTemplate) {
    if (!templateName?.trim()) messages.set('template_name', t('template.nameMissing'));
  } else if (!form.title.trim()) {
    messages.set('title', t('createEvent.titleRequired'));
  }

  if (intent === 'publish') {
    for (const issue of getPublishIssues({ ...form, all_day: allDay }, now)) {
      if (repeat && issue.field === 'start_time') continue;
      messages.set(issue.field as EventFormField, t(issue.messageKey));
    }
  } else if (intent === 'saveEdit' || requireDraftContent) {
    if (!form.description.trim()) messages.set('description', t('drafts.issueDescription'));
    if (!repeat && !form.start_time) {
      messages.set('start_time', t('createEvent.startTimeRequired'));
    }
  }

  if (repeat) {
    for (const field of buildRecurrenceRule(repeat).errors) {
      messages.set(field, repeatFieldMessage(field));
    }
  } else if (endsBeforeStart(form)) {
    messages.set('end_time', t('eventEdit.invalidTimeRangeError'));
  } else if (form.end_time && !form.start_time && !messages.has('start_time')) {
    messages.set('start_time', t('createEvent.startTimeRequired'));
  }

  const websiteUrl = form.website_url?.trim();
  if (websiteUrl) {
    if (!isValidEventUrl(websiteUrl)) {
      messages.set('website_url', t('createEvent.invalidUrlFormat'));
    } else if (websiteUrl.length > EVENT_TEXT_LIMITS.websiteUrl) {
      messages.set(
        'website_url',
        t('createEvent.linkTooLong', { max: EVENT_TEXT_LIMITS.websiteUrl })
      );
    }
  }

  if (form.help_needed) {
    const helpDescription = form.help_description?.trim() ?? '';
    if (!helpDescription && intent !== 'saveDraft' && !existingDraft) {
      messages.set('help_description', t('template.volunteerDescMissing'));
    } else if (helpDescription.length > EVENT_TEXT_LIMITS.helpDescription) {
      messages.set(
        'help_description',
        t('createEvent.volunteerTooLong', { max: EVENT_TEXT_LIMITS.helpDescription })
      );
    }
  }

  if ((form.disclaimer ?? '').trim().length > EVENT_TEXT_LIMITS.disclaimer) {
    messages.set(
      'disclaimer',
      t('createEvent.disclaimerTooLong', { max: EVENT_TEXT_LIMITS.disclaimer })
    );
  }

  return FORM_ORDER.flatMap((field) => {
    const message = messages.get(field);
    if (!message) return [];
    const label = t(FIELD_LABEL_KEYS[field]);
    return [{ field, message, label: label.endsWith('*') ? label.slice(0, -1).trimEnd() : label }];
  });
}

export function stillNeededFields(
  form: FormState,
  kind: EventFormKind,
  repeat: RepeatFormState | null
): string[] {
  if (kind === 'template') return [];

  const required = [
    { name: 'title', value: form.title },
    ...(kind === 'edit' ? [] : [{ name: 'category', value: form.categories }]),
    { name: 'date', value: repeat ? repeat.startLocal : form.start_time },
    { name: 'description', value: form.description },
  ];
  return required.filter((field) => field.value === '').map((field) => field.name);
}

export function issueSummaryTitle(intent: EventFormIntent, count: number): string {
  return t(
    intent === 'publish' ? 'createEvent.fixBeforePublishing' : 'createEvent.fixBeforeSaving',
    {
      count,
    }
  );
}
