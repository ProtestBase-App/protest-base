import axios from 'axios';

export function isNetworkError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) {
    return false;
  }

  return (
    error.code === 'ECONNABORTED' ||
    error.code === 'ERR_NETWORK' ||
    (!error.response && !!error.request) ||
    error.message === 'Network Error'
  );
}
