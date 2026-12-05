export interface OrganizationBase {
  $id: string;
  Name: string;
  $createdAt: string;
  $updatedAt: string;

  bio?: string | null;
  website_url?: string | null;
  location?: string | null;
  is_verified?: boolean;
  follower_count?: number;
  member_count?: number;
  avatar?: string | null;
  is_platform?: boolean;
}

export interface UserOrganization extends OrganizationBase {
  role: string;
}

export interface OrganizationDetail extends OrganizationBase {
  event_count?: number;
}

export interface OrganizationMember {
  $id: string;
  user_id: string;
  organization_id: string;
  joined_at: string;
  added_by?: string;
  $createdAt: string;
  $updatedAt: string;
}

export interface OrganizationDropdownItem {
  label: string;
  value: string;
}

export interface GetMyOrganizationsResponse {
  success: boolean;
  data: {
    organizations: UserOrganization[];
  };
}

export interface GetOrganizationMembersResponse {
  success: boolean;
  data: unknown[];
}
