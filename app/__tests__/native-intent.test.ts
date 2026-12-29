jest.mock('@/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { redirectSystemPath } from '@/app/+native-intent';
import * as deepLinks from '@/utils/deepLinkValidation';
import { logger } from '@/utils/logger';

const UUID = '3f2b8c1e-9d4a-4b6f-8a1c-5e7d9f0a2b3c';

describe('links that open the app', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it.each([
    [`protest-base://event/${UUID}`],
    [`protest-base-dev://event/${UUID}`],
    [`https://protestbase.be/event/${UUID}`],
  ])('opens the event of %s, at launch and while the app runs', (path) => {
    expect(redirectSystemPath({ path, initial: true })).toBe(`/event/${UUID}`);
    expect(redirectSystemPath({ path, initial: false })).toBe(`/event/${UUID}`);
  });

  it.each([
    ['protest-base://'],
    ['protest-base:///'],
    ['exp+protest-base://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081'],
    ['protest-base://about'],
    [`protest-base://create-event?fromEventId=${UUID}`],
    [`protest-base://event-edit/${UUID}?allUpcoming=true`],
    ['protest-base://event/..%2F..%2Fapp%2Fconfig'],
    ['https://protestbase.be/explore'],
  ])('starts at the first screen when the app is launched with %s', (path) => {
    expect(redirectSystemPath({ path, initial: true })).toBe('/');
  });

  it.each([
    ['protest-base://about'],
    [`protest-base://create-event?fromEventId=${UUID}`],
    [`protest-base://event-edit/${UUID}?allUpcoming=true`],
    ['protest-base://delete-account'],
    ['protest-base://event/..%2F..%2Fapp%2Fconfig'],
    [`protest-base://event/${UUID}?isCreated=true`],
  ])('stays where it is when %s arrives while the app runs', (path) => {
    expect(redirectSystemPath({ path, initial: false })).toBeNull();
  });

  it('never throws, whatever it is handed', () => {
    const odd = [undefined, null, 42, {}, '%', '://', 'protest-base://%E0%A4%A'];

    odd.forEach((path) => {
      expect(redirectSystemPath({ path: path as string, initial: true })).toBe('/');
      expect(redirectSystemPath({ path: path as string, initial: false })).toBeNull();
    });
  });

  it('refuses the link when reading it fails, and logs no link', () => {
    jest.spyOn(deepLinks, 'eventPathFromLink').mockImplementation(() => {
      throw new Error(`broken on protest-base://event/${UUID}`);
    });

    expect(redirectSystemPath({ path: `protest-base://event/${UUID}`, initial: true })).toBe('/');
    expect(redirectSystemPath({ path: `protest-base://event/${UUID}`, initial: false })).toBeNull();
    expect(JSON.stringify((logger.warn as jest.Mock).mock.calls)).not.toContain(UUID);
  });
});
