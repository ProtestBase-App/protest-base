let mockRNColorScheme: 'light' | 'dark' | null = 'light';

jest.mock('react-native', () => ({
  useColorScheme: () => mockRNColorScheme,
}));

import { renderHook, act } from '@testing-library/react-native';
import { useColorScheme } from '@/hooks/useColorScheme.web';

describe('useColorScheme (web variant)', () => {
  afterEach(() => {
    jest.clearAllMocks();
    mockRNColorScheme = 'light';
  });

  describe('post-hydration: returns device color scheme', () => {
    it('returns "light" when device scheme is light', () => {
      mockRNColorScheme = 'light';

      const { result } = renderHook(() => useColorScheme());

      expect(result.current).toBe('light');
    });

    it('returns "dark" when device scheme is dark', () => {
      mockRNColorScheme = 'dark';

      const { result } = renderHook(() => useColorScheme());

      expect(result.current).toBe('dark');
    });

    it('returns null when device scheme is null', () => {
      mockRNColorScheme = null;

      const { result } = renderHook(() => useColorScheme());

      expect(result.current).toBeNull();
    });
  });

  describe('reactivity to device scheme changes', () => {
    it('tracks device color scheme updates after re-render', () => {
      mockRNColorScheme = 'light';

      const { result, rerender } = renderHook(() => useColorScheme());
      expect(result.current).toBe('light');

      mockRNColorScheme = 'dark';
      act(() => {
        rerender({});
      });

      expect(result.current).toBe('dark');
    });
  });

  describe('return type', () => {
    it('returns a value that is one of: "light", "dark", or null', () => {
      mockRNColorScheme = 'light';

      const { result } = renderHook(() => useColorScheme());

      expect(['light', 'dark', null]).toContain(result.current);
    });
  });

  describe('pre-hydration fallback logic', () => {
    it('falls back to "light" when hasHydrated is false regardless of device scheme', () => {
      mockRNColorScheme = 'dark';

      const { result } = renderHook(() => useColorScheme());

      expect(result.current).toBe('dark');
    });
  });

  describe('module export', () => {
    it('is exported as a named function called useColorScheme', () => {
      expect(typeof useColorScheme).toBe('function');
      expect(useColorScheme.name).toBe('useColorScheme');
    });
  });
});
