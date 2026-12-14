export type InstagramImportFeature = 'available' | 'temporarily_unavailable';

export type InstagramImportStage = 'fetching' | 'reading';

export type InstagramImportFailureReason =
  'post_unavailable' | 'timeout' | 'temporarily_unavailable' | 'unknown';

export type InstagramImportDateField = 'date' | 'time';

export type InstagramImportPlaceField = 'street_address' | 'postal_code' | 'city';

export type InstagramImportUnverifiedField = InstagramImportDateField | InstagramImportPlaceField;

export type InstagramImportMissingField = 'title' | 'description' | 'category' | 'date';

export type InstagramImportExistingEventStatus = 'draft' | 'active' | 'past';

export interface InstagramImportOccurrence {
  label: string | null;
  date: string;
  start: string | null;
  end_date: string | null;
  end: string | null;
  all_day: boolean;
  start_time: string;
  end_time: string | null;
  unverified: InstagramImportDateField[];
}

export interface InstagramImportPrefill {
  title: string;
  description: string;
  categories: string[];
  images: string[];
  start_time: string | null;
  end_time: string | null;
  all_day: boolean;
  street_address: string;
  postal_code: string;
  city: string;
  country: string;
  website_url: string;
}

export interface InstagramImportHints {
  notAnEvent: boolean;
  missing: InstagramImportMissingField[];
  unverified: InstagramImportUnverifiedField[];
  pastDatesDropped: boolean;
  countryUnsupported: boolean;
  defaultImage: boolean;
  existingEventId: string | null;
  existingEventStatus: InstagramImportExistingEventStatus | null;
}

export interface InstagramImportResult {
  prefill: InstagramImportPrefill;
  occurrences: InstagramImportOccurrence[];
  hints: InstagramImportHints;
}

export type InstagramImportView =
  | { status: 'pending'; stage: InstagramImportStage }
  | { status: 'done'; result: InstagramImportResult }
  | { status: 'failed'; reason: InstagramImportFailureReason };

export interface InstagramImportPoll {
  view: InstagramImportView;
  rateLimitRemaining: number | null;
}

export type InstagramImportErrorKind =
  | 'invalid_link'
  | 'only_posts'
  | 'link_refused'
  | 'unavailable'
  | 'not_found'
  | 'rate_limited'
  | 'network'
  | 'timeout'
  | 'unknown';
