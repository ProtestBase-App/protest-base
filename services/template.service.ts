import api from './api';
import {
  EventTemplate,
  ParsedEventTemplate,
  CreateTemplateRequest,
  UpdateTemplateRequest,
  GetTemplatesQuery,
  GetTemplatesResponse,
  GetTemplateResponse,
} from '@/types/template.types';
import { API_LIMITS } from '@/constants/ApiConfig';

const parseTemplate = (template: EventTemplate): ParsedEventTemplate => {
  let parsedEventData = {};
  try {
    parsedEventData = JSON.parse(template.event_data);
  } catch {
    parsedEventData = {};
  }

  return {
    ...template,
    event_data: parsedEventData,
  };
};

export async function getTemplates(query: GetTemplatesQuery = {}): Promise<ParsedEventTemplate[]> {
  try {
    const { limit = API_LIMITS.TEMPLATES_DEFAULT, offset = 0, organization_id } = query;

    const params: Record<string, string | number> = { limit, offset };
    if (organization_id) {
      params.organization_id = organization_id;
    }

    const response = await api.get<GetTemplatesResponse>('/templates', {
      params,
    });

    const responseData = response.data;

    if (!responseData.success) {
      throw new Error('Failed to fetch templates');
    }

    let templates: EventTemplate[] = [];

    if (Array.isArray(responseData.data)) {
      templates = responseData.data;
    } else if (responseData.data && typeof responseData.data === 'object') {
      const nestedData = responseData.data as unknown as {
        data?: EventTemplate[];
        templates?: EventTemplate[];
      };
      if (Array.isArray(nestedData.data)) {
        templates = nestedData.data;
      } else if (Array.isArray(nestedData.templates)) {
        templates = nestedData.templates;
      }
    }

    return templates.map(parseTemplate);
  } catch (error: any) {
    if (error.response?.status === 401) {
      throw new Error('Please log in to view your templates');
    }

    throw new Error(error.response?.data?.error || error.message || 'Failed to fetch templates');
  }
}

export async function getTemplate(templateId: string): Promise<ParsedEventTemplate> {
  try {
    const response = await api.get<GetTemplateResponse>(
      `/templates/${encodeURIComponent(templateId)}`
    );

    if (!response.data.success) {
      throw new Error('Failed to fetch template');
    }

    return parseTemplate(response.data.data);
  } catch (error: any) {
    if (error.response?.status === 404) {
      throw new Error('Template not found');
    }
    if (error.response?.status === 403) {
      throw new Error('Access denied');
    }
    if (error.response?.status === 401) {
      throw new Error('Please log in to view this template');
    }

    throw new Error(error.response?.data?.error || error.message || 'Failed to fetch template');
  }
}

export async function createTemplate(
  templateData: CreateTemplateRequest
): Promise<ParsedEventTemplate> {
  try {
    const response = await api.post<GetTemplateResponse>('/templates', templateData);

    if (!response.data.success) {
      throw new Error('Failed to create template');
    }

    return parseTemplate(response.data.data);
  } catch (error: any) {
    if (error?.isRateLimited || error?.code === 'RATE_LIMIT_EXCEEDED') {
      throw error;
    }
    if (error.response?.status === 401) {
      throw new Error('Please log in to create a template');
    }
    if (error.response?.data?.code === 'TEMPLATE_NAME_TOO_LONG') {
      throw new Error('Template name is too long (max 100 characters)');
    }
    if (error.response?.data?.code === 'EVENT_DATA_TOO_LARGE') {
      throw new Error('Template data is too large');
    }

    throw new Error(error.response?.data?.error || error.message || 'Failed to create template');
  }
}

export async function updateTemplate(
  templateId: string,
  updates: UpdateTemplateRequest
): Promise<ParsedEventTemplate> {
  try {
    const response = await api.put<GetTemplateResponse>(
      `/templates/${encodeURIComponent(templateId)}`,
      updates
    );

    if (!response.data.success) {
      throw new Error('Failed to update template');
    }

    return parseTemplate(response.data.data);
  } catch (error: any) {
    if (error?.isRateLimited || error?.code === 'RATE_LIMIT_EXCEEDED') {
      throw error;
    }
    if (error.response?.status === 404) {
      throw new Error('Template not found');
    }
    if (error.response?.status === 403) {
      throw new Error('You do not have permission to update this template');
    }
    if (error.response?.status === 401) {
      throw new Error('Please log in to update this template');
    }
    if (error.response?.data?.code === 'TEMPLATE_NAME_TOO_LONG') {
      throw new Error('Template name is too long (max 100 characters)');
    }
    if (error.response?.data?.code === 'EVENT_DATA_TOO_LARGE') {
      throw new Error('Template data is too large');
    }

    throw new Error(error.response?.data?.error || error.message || 'Failed to update template');
  }
}

export async function deleteTemplate(templateId: string): Promise<void> {
  try {
    await api.delete(`/templates/${encodeURIComponent(templateId)}`);
  } catch (error: any) {
    if (error.response?.status === 404) {
      throw new Error('Template not found');
    }
    if (error.response?.status === 403) {
      throw new Error('You do not have permission to delete this template');
    }
    if (error.response?.status === 401) {
      throw new Error('Please log in to delete this template');
    }

    throw new Error(error.response?.data?.error || error.message || 'Failed to delete template');
  }
}
