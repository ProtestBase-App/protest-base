export interface CoOrganizerAvatar {
  id: string | null;
  name: string;
  avatar: string | null;
}

export type OwnerOrganizerRole = 'primary' | 'co';

export type EventCountry = 'belgium' | 'netherlands' | 'luxembourg' | 'france';

export interface Event {
  $id: string;
  $createdAt?: string;
  $updatedAt?: string;

  id: string;
  title: string;
  description: string;
  image?: string;
  images?: string[];

  street_address?: string | null;
  city?: string | null;
  region?: string | null;
  country: string;
  postal_code?: string | null;

  geocod_status?: string | null;
  geocod_lat?: number | null;
  geocod_lng?: number | null;

  start_time: string;
  end_time?: string;

  all_day?: boolean;

  series_id?: string | null;

  organization_id?: string;
  organization_name?: string | null;
  owner_organizer_role?: OwnerOrganizerRole | null;

  organizer_id?: string;
  organizer_name: string;
  co_organizers?: string[];

  website_url?: string | null;
  categories?: string[];
  disclaimer?: string | null;
  help_needed?: boolean;
  help_description?: string;

  view_count?: number;
  participant_count?: number;
  save_count?: number;
  like_count?: number;

  status?: EventStatus;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;

  created_via?: EventCreatedVia;

  confidence_score?: number | null;
  confidence_details?: Record<string, unknown> | null;

  organizer_avatar?: string | null;
  co_organizer_avatars?: CoOrganizerAvatar[];
}

export type EventStatus = 'draft' | 'active' | 'cancelled' | 'past';

export type EventCreatedVia = 'user' | 'automation';

export interface PickedImage {
  uri: string;
  mimeType?: string;
  fileName?: string | null;
}

export interface CreateEventRequest {
  organization_id: string;
  title: string;
  description: string;
  start_time: string;

  end_time?: string;

  all_day?: boolean;

  street_address?: string;
  city?: string;
  region?: string;
  country?: string;
  postal_code?: string;

  image?: PickedImage;

  images?: (PickedImage | string)[];

  website_url?: string;
  categories?: string | string[];
  disclaimer?: string;
  co_organizers?: string[];
  help_needed?: boolean;
  help_description?: string;

  owner_is_co_organizer?: boolean;

  is_draft?: boolean;

  geocod_status?: string;
  geocod_lat?: number;
  geocod_lng?: number;
}

export type CreateDraftRequest = Omit<CreateEventRequest, 'description' | 'start_time'> & {
  description?: string;
  start_time?: string;
};

export type UpdateEventRequest = Partial<
  Omit<CreateEventRequest, 'organization_id' | 'image' | 'images'>
> & {
  image?: PickedImage | string;

  images?: (PickedImage | string)[] | null;
};

export interface PublishDraftResponse {
  $id: string;
  status: 'active' | 'past';
}

export interface EventDisplay extends Event {
  startDateFull: string;
  endDateFull: string | null;
  startDateNoFormat: string;
  endDateNoFormat: string | null;
  start_date: string;
  end_date: string;
}

export type DuplicateRelationship = 'own' | 'co_organized' | 'other_org';

export type DuplicateReason = 'url' | 'content' | 'url-recurring' | 'fuzzy';

export type DuplicateStrength = 'strong' | 'weak';

export interface DuplicateSummary {
  id: string;
  title: string | null;
  start_time: string | null;
  city: string | null;
  status: string | null;
  organization_id: string | null;
  relationship: DuplicateRelationship;
  reason: DuplicateReason;
  strength: DuplicateStrength;
  similarity?: number;
  occurrence_start_time?: string | null;
}

export interface DuplicateWarningReport {
  possibleDuplicates?: DuplicateSummary[];
}
