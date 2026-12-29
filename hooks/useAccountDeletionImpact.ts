import { useEffect, useState } from 'react';
import { useUserOrganizations } from '@/context/UserOrganizationsProvider';
import { getOrganizationMemberCount } from '@/services/organizer.service';
import { logger } from '@/utils/logger';

export interface OrganizationDeletionImpact {
  id: string;
  name: string;
  shared: boolean;
  owner: boolean;
}

export type AccountDeletionImpact =
  | { status: 'loading' }
  | { status: 'unknown' }
  | { status: 'ready'; organizations: OrganizationDeletionImpact[] };

export function useAccountDeletionImpact(): AccountDeletionImpact {
  const { userOrganizations, loading, error } = useUserOrganizations();
  const [impact, setImpact] = useState<AccountDeletionImpact>({ status: 'loading' });

  useEffect(() => {
    if (loading) return;
    let active = true;

    const readImpact = async (): Promise<AccountDeletionImpact> => {
      if (error) return { status: 'unknown' };
      const organizations = await Promise.all(
        userOrganizations.map(async (organization) => ({
          id: organization.$id,
          name: organization.Name,
          shared: (await getOrganizationMemberCount(organization.$id)) > 1,
          owner: organization.role === 'owner',
        }))
      );
      return { status: 'ready', organizations };
    };

    void readImpact()
      .catch((reason: unknown): AccountDeletionImpact => {
        logger.warn('[DeleteAccount] Could not read the organization members', {
          error: reason instanceof Error ? reason.message : String(reason),
        });
        return { status: 'unknown' };
      })
      .then((next) => {
        if (active) setImpact(next);
      });

    return () => {
      active = false;
    };
  }, [loading, error, userOrganizations]);

  return impact;
}
