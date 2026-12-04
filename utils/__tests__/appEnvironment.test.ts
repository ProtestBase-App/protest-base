let mockApplicationId: string | null = null;
jest.mock('expo-application', () => ({
  __esModule: true,
  get applicationId() {
    return mockApplicationId;
  },
}));

import { isProductionApp, PRODUCTION_APPLICATION_ID } from '@/utils/appEnvironment';

describe('isProductionApp', () => {
  it('is true for the store app identifier', () => {
    mockApplicationId = PRODUCTION_APPLICATION_ID;
    expect(isProductionApp()).toBe(true);
  });

  it.each(['be.protestbase.app.dev', 'be.protestbase.app.preview', null])(
    'is false for %j',
    (applicationId) => {
      mockApplicationId = applicationId;
      expect(isProductionApp()).toBe(false);
    }
  );
});
