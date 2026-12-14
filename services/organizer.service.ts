import api from './api';
import {
  UserOrganization,
  OrganizationDetail,
  OrganizationDropdownItem,
  GetMyOrganizationsResponse,
  GetOrganizationMembersResponse,
} from '@/types/organization.types';
import { logger } from '@/utils/logger';

export type Organization = UserOrganization;

export interface PaginationInfo {
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface GetOrganizationsQuery {
  limit?: number;
  offset?: number;
  page?: number;
  search?: string;
}

interface OrganizationsApiResponse {
  success: boolean;
  data: {
    organizations: Organization[];
    dropdownItems: OrganizationDropdownItem[];
    pagination: PaginationInfo;
  };
}

export async function getOrganizersBackend(query?: GetOrganizationsQuery): Promise<{
  organizations: Organization[];
  dropdownItems: OrganizationDropdownItem[];
  pagination: PaginationInfo;
}> {
  try {
    const params: Record<string, string | number> = {};
    if (query?.limit) params.limit = query.limit;
    if (query?.offset) params.offset = query.offset;
    if (query?.page) params.page = query.page;
    if (query?.search) params.search = query.search;

    const response = await api.get<OrganizationsApiResponse>('/organizations', { params });

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to fetch organizations');
    }

    return response.data.data;
  } catch (error: any) {
    throw new Error(
      error.response?.data?.error || error.message || 'Failed to fetch organizations'
    );
  }
}

export async function getAllOrganizers(): Promise<{
  organizations: Organization[];
  dropdownItems: OrganizationDropdownItem[];
}> {
  const allOrganizations: Organization[] = [];
  const allDropdownItems: OrganizationDropdownItem[] = [];
  let offset = 0;
  const limit = 100;
  let hasMore = true;
  const MAX_PAGES = 100;
  let pageCount = 0;

  try {
    while (hasMore && pageCount < MAX_PAGES) {
      pageCount++;
      const response = await getOrganizersBackend({ limit, offset });
      allOrganizations.push(...response.organizations);
      allDropdownItems.push(...response.dropdownItems);
      hasMore = response.pagination.hasMore;
      offset += limit;
    }

    if (pageCount >= MAX_PAGES && hasMore) {
      logger.error('[organizer.service] Pagination limit exceeded', {
        pageCount,
        totalFetched: allOrganizations.length,
      });
    }

    return {
      organizations: allOrganizations,
      dropdownItems: allDropdownItems,
    };
  } catch (error: any) {
    throw new Error(error.message || 'Failed to fetch all organizations');
  }
}

export class OrganizationNotFoundError extends Error {
  code = 'ORGANIZATION_NOT_FOUND' as const;
  constructor(organizationId: string) {
    super(`Organization with ID ${organizationId} not found`);
    this.name = 'OrganizationNotFoundError';
  }
}

export async function getOrganizationById(organizationId: string): Promise<OrganizationDetail> {
  try {
    const response = await api.get<{
      success: boolean;
      data: OrganizationDetail;
    }>(`/organizations/${encodeURIComponent(organizationId)}`);

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to fetch organization');
    }

    logger.debug('[organizer.service] getOrganizationById', { organizationId });
    return response.data.data;
  } catch (error: any) {
    if (
      error?.isRateLimited ||
      error?.code === 'RATE_LIMIT_EXCEEDED' ||
      error?.code === 'ACCOUNT_LOCKED'
    ) {
      throw error;
    }
    if (error.response?.status === 404 && error.response?.data?.code === 'ORGANIZATION_NOT_FOUND') {
      throw new OrganizationNotFoundError(organizationId);
    }
    throw new Error(error.response?.data?.error || error.message || 'Failed to fetch organization');
  }
}

export async function getMyOrganizations(): Promise<{
  organizations: UserOrganization[];
  dropdownItems: OrganizationDropdownItem[];
}> {
  try {
    const response = await api.get<GetMyOrganizationsResponse>('/organizations/my');

    if (!response.data.success || !response.data.data) {
      throw new Error('Failed to fetch user organizations');
    }

    const organizations = response.data.data.organizations || [];

    const dropdownItems: OrganizationDropdownItem[] = organizations.map((org) => ({
      label: org.Name,
      value: org.$id,
    }));

    return {
      organizations,
      dropdownItems,
    };
  } catch (error: any) {
    throw new Error(
      error.response?.data?.error || error.message || 'Failed to fetch user organizations'
    );
  }
}

export async function getOrganizationMemberCount(organizationId: string): Promise<number> {
  try {
    const response = await api.get<GetOrganizationMembersResponse>(
      `/organizations/${encodeURIComponent(organizationId)}/members`
    );

    if (!response.data.success || !Array.isArray(response.data.data)) {
      throw new Error('Failed to fetch organization members');
    }

    return response.data.data.length;
  } catch (error: any) {
    throw new Error(
      error.response?.data?.error || error.message || 'Failed to fetch organization members'
    );
  }
}
