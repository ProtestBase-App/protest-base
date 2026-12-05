import { parseAsUTC } from '@/utils/eventFormatters';

export type PublishIssueCode =
  | 'DESCRIPTION_REQUIRED'
  | 'CATEGORY_REQUIRED'
  | 'LOCATION_REQUIRED'
  | 'START_TIME_FUTURE_REQUIRED'
  | 'INCOMPLETE';

export interface PublishIssue {
  field: string;
  code: PublishIssueCode;
  messageKey: string;
}

export interface PublishReadinessInput {
  description?: string | null;
  categories?: string | string[] | null;
  city?: string | null;
  street_address?: string | null;
  start_time?: string | null;
}

const CODE_TO_MESSAGE_KEY: Record<PublishIssueCode, string> = {
  DESCRIPTION_REQUIRED: 'drafts.issueDescription',
  CATEGORY_REQUIRED: 'drafts.issueCategory',
  LOCATION_REQUIRED: 'drafts.issueLocation',
  START_TIME_FUTURE_REQUIRED: 'drafts.issueStartTime',
  INCOMPLETE: 'drafts.issueIncomplete',
};

function hasNonEmpty(value?: string | null): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

function hasCategory(categories?: string | string[] | null): boolean {
  if (!categories) return false;
  if (Array.isArray(categories)) return categories.some((c) => hasNonEmpty(c));
  return hasNonEmpty(categories);
}

function isFutureStart(startTime: string | null | undefined, now: Date): boolean {
  if (!hasNonEmpty(startTime)) return false;
  const date = parseAsUTC(startTime as string);
  if (Number.isNaN(date.getTime())) return false;
  return date.getTime() > now.getTime();
}

export function getPublishIssues(
  input: PublishReadinessInput,
  now: Date = new Date()
): PublishIssue[] {
  const issues: PublishIssue[] = [];

  if (!hasNonEmpty(input.description)) {
    issues.push({
      field: 'description',
      code: 'DESCRIPTION_REQUIRED',
      messageKey: CODE_TO_MESSAGE_KEY.DESCRIPTION_REQUIRED,
    });
  }

  if (!hasCategory(input.categories)) {
    issues.push({
      field: 'categories',
      code: 'CATEGORY_REQUIRED',
      messageKey: CODE_TO_MESSAGE_KEY.CATEGORY_REQUIRED,
    });
  }

  if (!isFutureStart(input.start_time, now)) {
    issues.push({
      field: 'start_time',
      code: 'START_TIME_FUTURE_REQUIRED',
      messageKey: CODE_TO_MESSAGE_KEY.START_TIME_FUTURE_REQUIRED,
    });
  }

  return issues;
}

export function publishFieldToMessageKey(field: string): string {
  switch (field) {
    case 'description':
      return CODE_TO_MESSAGE_KEY.DESCRIPTION_REQUIRED;
    case 'categories':
      return CODE_TO_MESSAGE_KEY.CATEGORY_REQUIRED;
    case 'city':
    case 'street_address':
    case 'location':
      return CODE_TO_MESSAGE_KEY.LOCATION_REQUIRED;
    case 'start_time':
      return CODE_TO_MESSAGE_KEY.START_TIME_FUTURE_REQUIRED;
    default:
      return CODE_TO_MESSAGE_KEY.INCOMPLETE;
  }
}
