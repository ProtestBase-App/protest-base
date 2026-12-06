import type {
  CreateDraftRequest,
  CreateEventRequest,
  DuplicateWarningReport,
  EventStatus,
  UpdateEventRequest,
} from '@/types/event.types';

export type RecurrenceFrequency = 'weekly' | 'every_2_weeks' | 'monthly';

export type Weekday =
  'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export type WeekOfMonth = 1 | 2 | 3 | 4 | -1;

export interface RecurrenceInput {
  frequency: RecurrenceFrequency;
  weekday: Weekday;
  week_of_month?: WeekOfMonth;
  start_local: string;
  end_local?: string;
  starts_on?: string;
  until?: string;
  count?: number;
}

type WithRecurrence<T> = Omit<T, 'start_time' | 'end_time' | 'all_day'> & {
  recurrence: RecurrenceInput;
};

export type CreateSeriesRequest = WithRecurrence<CreateEventRequest>;
export type CreateSeriesDraftRequest = WithRecurrence<CreateDraftRequest>;

export interface RecurrenceOccurrence {
  start_time: string;
  end_time: string | null;
}

export interface RecurrencePreview {
  occurrences: RecurrenceOccurrence[];
  count: number;
  max: number;
  window_end: string;
}

interface EventSeriesRule {
  id: string;
  frequency: RecurrenceFrequency;
  weekday: Weekday;
  week_of_month: WeekOfMonth | null;
  start_local: string | null;
  end_local: string | null;
  starts_on: string;
  window_end: string;
  max_occurrences: number;
}

export interface EventSeriesSummary extends EventSeriesRule {
  until: string;
  occurrence_count: number;
  occurrences: (RecurrenceOccurrence & { $id: string })[];
}

export interface EventSeriesOccurrence extends RecurrenceOccurrence {
  $id: string;
  status: EventStatus;
}

export interface EventSeries extends EventSeriesRule {
  until_date: string;
  occurrences: EventSeriesOccurrence[];
  can_add_dates: boolean;
}

export type SeriesScope = 'only' | 'following';

export type SeriesEditRequest = Omit<UpdateEventRequest, 'start_time' | 'end_time' | 'all_day'> & {
  start_local?: string;
  end_local?: string | null;
};

export interface SeriesEditResult {
  updated: number;
  series: EventSeries;
}

export interface SeriesCancelResult {
  cancelled: number;
  deleted: number;
  series: EventSeries | null;
}

export interface SeriesDeleteResult {
  deleted: number;
  series: EventSeries | null;
}

export interface SeriesPublishResult {
  published: number;
  series: EventSeries;
}

export interface SeriesAddDatesResult {
  created: number;
  series: EventSeries;
}

export type SeriesAddDatesRequest = { add_count: number } | { until: string };

export interface CreateEventReport extends DuplicateWarningReport {
  series?: EventSeriesSummary;
}

export type RepeatFrequency = 'once' | RecurrenceFrequency;

export type RepeatEndMode = 'count' | 'until';

export interface RepeatFormState {
  frequency: RepeatFrequency;
  weekday: Weekday;
  weekOfMonth: WeekOfMonth;
  startLocal: string;
  endLocal: string;
  startsOn: string;
  endMode: RepeatEndMode;
  until: string;
  count: string;
}
