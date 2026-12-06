export interface TemplateEventData {
  organization_id?: string;

  title?: string;
  description?: string;

  street_address?: string;
  city?: string;
  region?: string;
  country?: string;
  postal_code?: string | number;

  website_url?: string;

  categories?: string | string[];

  disclaimer?: string;
  co_organizers?: string[];
  help_needed?: boolean;
  help_description?: string;
}

export interface EventTemplate {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
  name: string;
  description?: string;
  organizer_id: string;
  event_data: string;
  image_url?: string | null;
  image_urls?: string[];
}

export interface ParsedEventTemplate {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
  name: string;
  description?: string;
  organizer_id: string;
  event_data: TemplateEventData;
  image_url?: string | null;
  image_urls?: string[];
}

export interface CreateTemplateRequest {
  organization_id: string;
  name: string;
  description?: string;
  event_data: TemplateEventData;
  image_urls?: string[];
}

export interface UpdateTemplateRequest {
  name?: string;
  description?: string;
  event_data?: TemplateEventData;
  image_urls?: string[] | null;
}

export interface GetTemplatesQuery {
  limit?: number;
  offset?: number;
  organization_id?: string;
}

export interface GetTemplatesResponse {
  success: boolean;
  data: EventTemplate[];
}

export interface GetTemplateResponse {
  success: boolean;
  data: EventTemplate;
}

export interface PastEventForTemplate {
  $id: string;
  title: string;
  formattedDate: string;
  city?: string | null;
  firstCategory?: string;
}
