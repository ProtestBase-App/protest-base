import { useGlobalContext } from '@/context/GlobalProvider';
import { User } from '@/types/auth.types';

export interface AuthState {
  isLogged: boolean;

  user: User | null;

  loading: boolean;
}

export function useAuth(): AuthState {
  const { isLogged, user, loading } = useGlobalContext();

  return {
    isLogged,
    user,
    loading,
  };
}
