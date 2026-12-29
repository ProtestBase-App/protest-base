import {
  getPublishIssues,
  publishFieldToMessageKey,
  PublishReadinessInput,
} from '@/utils/eventPublishReadiness';

const FUTURE = '2999-01-01T10:00:00Z';
const PAST = '2000-01-01T10:00:00Z';

const validInput: PublishReadinessInput = {
  description: 'A real description of the event.',
  categories: 'Protest',
  city: 'Brussels',
  street_address: '',
  start_time: FUTURE,
};

const codes = (input: PublishReadinessInput) => getPublishIssues(input).map((i) => i.code);

describe('getPublishIssues', () => {
  it('returns no issues when everything is complete and the date is in the future', () => {
    expect(getPublishIssues(validInput)).toEqual([]);
  });

  it('flags a missing description', () => {
    expect(codes({ ...validInput, description: '   ' })).toContain('DESCRIPTION_REQUIRED');
  });

  it('flags missing categories (empty string and empty array)', () => {
    expect(codes({ ...validInput, categories: '' })).toContain('CATEGORY_REQUIRED');
    expect(codes({ ...validInput, categories: [] })).toContain('CATEGORY_REQUIRED');
    expect(codes({ ...validInput, categories: ['  '] })).toContain('CATEGORY_REQUIRED');
  });

  it('accepts categories as a string or a non-empty array', () => {
    expect(codes({ ...validInput, categories: 'Strike' })).not.toContain('CATEGORY_REQUIRED');
    expect(codes({ ...validInput, categories: ['Strike'] })).not.toContain('CATEGORY_REQUIRED');
  });

  it('does NOT block publishing when both city and street_address are empty', () => {
    expect(codes({ ...validInput, city: '', street_address: '' })).not.toContain(
      'LOCATION_REQUIRED'
    );
    expect(codes({ ...validInput, city: undefined, street_address: undefined })).toEqual([]);
  });

  it('flags a past start_time', () => {
    expect(codes({ ...validInput, start_time: PAST })).toContain('START_TIME_FUTURE_REQUIRED');
  });

  it('flags a missing or empty start_time', () => {
    expect(codes({ ...validInput, start_time: '' })).toContain('START_TIME_FUTURE_REQUIRED');
    expect(codes({ ...validInput, start_time: undefined })).toContain('START_TIME_FUTURE_REQUIRED');
  });

  it('accepts a future start_time', () => {
    expect(codes({ ...validInput, start_time: FUTURE })).not.toContain(
      'START_TIME_FUTURE_REQUIRED'
    );
  });

  it('returns every failure at once for a wholly empty draft', () => {
    const result = codes({});
    expect(result).toEqual(
      expect.arrayContaining([
        'DESCRIPTION_REQUIRED',
        'CATEGORY_REQUIRED',
        'START_TIME_FUTURE_REQUIRED',
      ])
    );
    expect(result).toHaveLength(3);
  });

  it('attaches an i18n message key to every issue', () => {
    for (const issue of getPublishIssues({})) {
      expect(issue.messageKey).toMatch(/^drafts\.issue/);
    }
  });
});

describe('getPublishIssues for an all day event', () => {
  const NOW = new Date('2026-06-12T10:00:00Z');
  const TODAY = '2026-06-11T22:00:00.000Z';
  const YESTERDAY = '2026-06-10T22:00:00.000Z';
  const TWO_DAYS_AGO = '2026-06-09T22:00:00.000Z';
  const codesAt = (input: PublishReadinessInput) =>
    getPublishIssues(input, NOW).map((issue) => issue.code);

  it('is accepted on its own day, although its start has passed', () => {
    expect(codesAt({ ...validInput, start_time: TODAY, all_day: true })).toEqual([]);
  });

  it('is refused once its day is over', () => {
    expect(codesAt({ ...validInput, start_time: YESTERDAY, all_day: true })).toEqual([
      'START_TIME_FUTURE_REQUIRED',
    ]);
  });

  it('is accepted while its last day is today or later', () => {
    expect(
      codesAt({ ...validInput, start_time: YESTERDAY, end_time: TODAY, all_day: true })
    ).toEqual([]);
    expect(
      codesAt({
        ...validInput,
        start_time: TWO_DAYS_AGO,
        end_time: '2026-06-12T21:59:59.999Z',
        all_day: true,
      })
    ).toEqual([]);
  });

  it('is refused when its last day is over', () => {
    expect(
      codesAt({ ...validInput, start_time: TWO_DAYS_AGO, end_time: YESTERDAY, all_day: true })
    ).toEqual(['START_TIME_FUTURE_REQUIRED']);
  });

  it('counts only its first day when the end is unreadable or earlier', () => {
    expect(
      codesAt({ ...validInput, start_time: YESTERDAY, end_time: 'later', all_day: true })
    ).toEqual(['START_TIME_FUTURE_REQUIRED']);
    expect(
      codesAt({ ...validInput, start_time: TODAY, end_time: TWO_DAYS_AGO, all_day: true })
    ).toEqual([]);
  });

  it('follows the timed rule once it has a time', () => {
    expect(
      codesAt({ ...validInput, start_time: '2026-06-12T08:00:00.000Z', all_day: true })
    ).toEqual(['START_TIME_FUTURE_REQUIRED']);
  });

  it('still refuses a midnight start today without the all day value', () => {
    expect(codesAt({ ...validInput, start_time: TODAY })).toEqual(['START_TIME_FUTURE_REQUIRED']);
    expect(codesAt({ ...validInput, start_time: TODAY, all_day: false })).toEqual([
      'START_TIME_FUTURE_REQUIRED',
    ]);
  });

  it('is accepted in the future like any event', () => {
    expect(
      codesAt({ ...validInput, start_time: '2026-06-12T22:00:00.000Z', all_day: true })
    ).toEqual([]);
  });
});

describe('publishFieldToMessageKey', () => {
  it('maps known backend field names to their message keys', () => {
    expect(publishFieldToMessageKey('description')).toBe('drafts.issueDescription');
    expect(publishFieldToMessageKey('categories')).toBe('drafts.issueCategory');
    expect(publishFieldToMessageKey('city')).toBe('drafts.issueLocation');
    expect(publishFieldToMessageKey('street_address')).toBe('drafts.issueLocation');
    expect(publishFieldToMessageKey('start_time')).toBe('drafts.issueStartTime');
  });

  it('falls back to a generic key for unknown fields', () => {
    expect(publishFieldToMessageKey('something_else')).toBe('drafts.issueIncomplete');
  });
});
