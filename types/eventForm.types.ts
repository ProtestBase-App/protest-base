import { PickedImage } from '@/types/event.types';
import type { RepeatFormState } from '@/types/eventSeries.types';
import type { RepeatField } from '@/utils/recurrence';

export interface FormState {
  organization_id: string;
  title: string;
  description: string;
  images: (PickedImage | string)[];
  street_address: string;
  city: string;
  region: string;
  country: string;
  start_time: string;
  end_time: string;
  all_day?: boolean;
  organizer_name: string;
  website_url: string;
  categories: string;
  disclaimer: string;
  postal_code: string | null;
  co_organizers: string[];
  help_needed: boolean;
  help_description: string | null;
  owner_is_co_organizer?: boolean;
  geocod_lat: number | null;
  geocod_lng: number | null;
  repeat?: RepeatFormState;
}

export type EventFormKind = 'create' | 'draft' | 'edit' | 'template';

export type EventFormIntent = 'publish' | 'saveEdit' | 'saveDraft' | 'saveTemplate';

export type EventFormField =
  | 'organization'
  | 'template_name'
  | 'title'
  | 'description'
  | 'categories'
  | 'start_time'
  | 'end_time'
  | RepeatField
  | 'website_url'
  | 'help_description'
  | 'disclaimer';

export interface EventFormIssue {
  field: EventFormField;
  label: string;
  message: string;
}

export type EventFormErrors = Partial<Record<EventFormField, string>>;

export type EventFormMode = 'create-event' | 'edit-event' | 'create-template' | 'edit-template';

export interface SavedPin {
  latitude: number;
  longitude: number;
  street: string;
}

export interface EventFormProps {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  errors?: EventFormErrors;
  userLanguage: string;
  mode?: EventFormMode;
  scrollViewRef?: React.RefObject<any>;
  isAllDay?: boolean;
  showRepeat?: boolean;
}
