jest.mock('@/utils/i18n', () => ({
  t: jest.fn((key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key
  ),
}));

import type {
  InstagramImportHints,
  InstagramImportOccurrence,
  InstagramImportPrefill,
  InstagramImportResult,
} from '@/types/instagramImport.types';
import {
  existingEventHref,
  extractPostLink,
  formatRetryTime,
  importMarks,
  importReviewLines,
  importToFormStart,
  occurrenceSummary,
} from '@/utils/instagramImport';

const POST_LINK = 'https://www.instagram.com/p/DAbCdEfGhIj/';

const makeOccurrence = (
  overrides: Partial<InstagramImportOccurrence> = {}
): InstagramImportOccurrence => ({
  label: null,
  date: '2027-06-12',
  start: '14:00',
  end_date: null,
  end: '17:00',
  all_day: false,
  start_time: '2027-06-12T12:00:00.000Z',
  end_time: '2027-06-12T15:00:00.000Z',
  unverified: [],
  ...overrides,
});

const makeResult = (
  overrides: {
    prefill?: Partial<InstagramImportPrefill>;
    hints?: Partial<InstagramImportHints>;
    occurrences?: InstagramImportOccurrence[];
  } = {}
): InstagramImportResult => ({
  prefill: {
    title: 'March for housing',
    description: 'Bring a banner.',
    categories: ['Protest'],
    images: ['https://storage.example/a.jpg', 'https://storage.example/b.jpg'],
    start_time: '2027-06-12T12:00:00.000Z',
    end_time: '2027-06-12T15:00:00.000Z',
    all_day: false,
    street_address: 'Place de la Monnaie',
    postal_code: '1000',
    city: 'Bruxelles',
    country: 'belgium',
    website_url: POST_LINK,
    ...overrides.prefill,
  },
  occurrences: overrides.occurrences ?? [makeOccurrence()],
  hints: {
    notAnEvent: false,
    missing: [],
    unverified: [],
    pastDatesDropped: false,
    countryUnsupported: false,
    defaultImage: false,
    existingEventId: null,
    existingEventStatus: null,
    ...overrides.hints,
  },
});

const options = { franceEnabled: false };

describe('extractPostLink', () => {
  it('trims a link pasted on its own', () => {
    expect(extractPostLink(`  ${POST_LINK}\n`)).toBe(POST_LINK);
  });

  it('keeps the query of a share link', () => {
    const shared = 'https://www.instagram.com/p/DAbCdEfGhIj/?igsh=MWx5c2Fy&img_index=2';
    expect(extractPostLink(shared)).toBe(shared);
  });

  it('keeps only the link when it sits among other words', () => {
    expect(extractPostLink(`Look at this: ${POST_LINK}. See you there!`)).toBe(POST_LINK);
    expect(extractPostLink(`(${POST_LINK})`)).toBe(POST_LINK);
    expect(extractPostLink(`Look:${POST_LINK}`)).toBe(POST_LINK);
    expect(extractPostLink(`[the post](${POST_LINK})`)).toBe(POST_LINK);
    expect(extractPostLink(`"${POST_LINK}"`)).toBe(POST_LINK);
  });

  it('keeps a link whole when its query holds another link', () => {
    const nested = 'instagram.com/p/DAbCdEfGhIj/?next=https://example.org/a';

    expect(extractPostLink(nested)).toBe(nested);
    expect(extractPostLink(`https://www.${nested}`)).toBe(`https://www.${nested}`);
  });

  it('takes the Instagram link when the text holds several links', () => {
    expect(extractPostLink(`https://example.org/a and ${POST_LINK}`)).toBe(POST_LINK);
    expect(extractPostLink(`${POST_LINK} then https://www.instagram.com/p/DZzZzZzZzZz/`)).toBe(
      POST_LINK
    );
  });

  it.each([
    ['instagram.com/p/DAbCdEfGhIj'],
    ['www.instagram.com/p/DAbCdEfGhIj/'],
    ['m.instagram.com/p/DAbCdEfGhIj/'],
    ['http://instagram.com/p/DAbCdEfGhIj/'],
    ['HTTPS://WWW.INSTAGRAM.COM/p/DAbCdEfGhIj/'],
    ['https://www.instagram.com/some.user_1/p/DAbCdEfGhIj/'],
    ['https://www.instagram.com/reel/DAbCdEfGhIj/'],
    ['https://www.instagram.com'],
  ])('accepts the Instagram address %s and leaves the rest to the server', (link) => {
    expect(extractPostLink(`  ${link}  `)).toBe(link);
    expect(extractPostLink(`(see ${link}).`)).toBe(link);
  });

  it.each([
    ['nothing', '   '],
    ['plain words', 'correct horse battery staple'],
    ['one word', 'Tr0ub4dor&3'],
    ['a link to another site', 'https://example.org/p/DAbCdEfGhIj/'],
    ['two links to other sites', 'https://example.org/a then https://example.org/b'],
    ['a host that only starts like Instagram', 'https://www.instagram.com.evil.example/p/DAbC/'],
    ['a host that only ends like Instagram', 'https://notinstagram.com/p/DAbCdEfGhIj/'],
    ['a look alike host', 'https://instagram.co/p/DAbCdEfGhIj/'],
    ['another Instagram host', 'https://api.instagram.com/p/DAbCdEfGhIj/'],
    ['the short link host', 'https://instagr.am/p/DAbCdEfGhIj/'],
    ['a link with sign in details', 'https://user:pass@www.instagram.com/p/DAbCdEfGhIj/'],
    ['a host hidden behind an at sign', 'https://www.instagram.com@evil.example/p/DAbCdEfGhIj/'],
    ['a link with a port', 'https://www.instagram.com:8443/p/DAbCdEfGhIj/'],
    ['another scheme', 'javascript://www.instagram.com/p/DAbCdEfGhIj/'],
    ['a file transfer link', 'ftp://www.instagram.com/p/DAbCdEfGhIj/'],
    ['an email address', 'someone@instagram.com'],
    ['the Instagram address inside another link', 'https://example.org/instagram.com/p/DAbC/'],
    ['the Instagram address in a query', 'https://example.org/?u=instagram.com/p/DAbCdEfGhIj'],
  ])('finds no link in %s', (_label, pasted) => {
    expect(extractPostLink(pasted)).toBe('');
  });

  it('finds no link in one that is longer than the server reads', () => {
    const longest = `${POST_LINK}?q=${'a'.repeat(2048 - POST_LINK.length - 3)}`;

    expect(longest).toHaveLength(2048);
    expect(extractPostLink(longest)).toBe(longest);
    expect(extractPostLink(`${longest}a`)).toBe('');
  });

  it('reads a very long text without slowing down', () => {
    const noise = `${'.'.repeat(200_000)}a ${'('.repeat(200_000)} ${'x'.repeat(200_000)}`;
    const started = Date.now();

    expect(extractPostLink(`${noise} ${POST_LINK}`)).toBe(POST_LINK);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe('importToFormStart', () => {
  it('fills the form from the result', () => {
    const { values, review } = importToFormStart(makeResult(), null, options);

    expect(values).toEqual({
      title: 'March for housing',
      description: 'Bring a banner.',
      categories: 'Protest',
      images: ['https://storage.example/a.jpg', 'https://storage.example/b.jpg'],
      start_time: '2027-06-12T12:00:00.000Z',
      end_time: '2027-06-12T15:00:00.000Z',
      street_address: 'Place de la Monnaie',
      city: 'Bruxelles',
      postal_code: '1000',
      country: 'belgium',
      website_url: POST_LINK,
    });
    expect(review).toEqual({
      notAnEvent: false,
      pastDatesDropped: false,
      placeLeftOut: false,
      noImage: false,
      unverified: [],
    });
  });

  it('never touches the organization, the co-organizers or the volunteers', () => {
    const { values } = importToFormStart(makeResult(), null, options);

    expect(values).not.toHaveProperty('organization_id');
    expect(values).not.toHaveProperty('co_organizers');
    expect(values).not.toHaveProperty('help_needed');
    expect(values).not.toHaveProperty('region');
    expect(values).not.toHaveProperty('geocod_lat');
  });

  describe('text and category', () => {
    it('puts the title on one line, as the title field does', () => {
      const { values } = importToFormStart(
        makeResult({ prefill: { title: ' March\nfor   housing ' } }),
        null,
        options
      );

      expect(values.title).toBe('March for housing');
    });

    it('takes the first category as the one category of the form', () => {
      const { values } = importToFormStart(
        makeResult({ prefill: { categories: ['Strike', 'Protest'] } }),
        null,
        options
      );

      expect(values.categories).toBe('Strike');
    });

    it('leaves the category empty when there is none or it is unknown', () => {
      expect(
        importToFormStart(makeResult({ prefill: { categories: [] } }), null, options).values
          .categories
      ).toBe('');
      expect(
        importToFormStart(makeResult({ prefill: { categories: ['Party'] } }), null, options).values
          .categories
      ).toBe('');
    });
  });

  describe('images', () => {
    it('keeps five at most', () => {
      const images = Array.from(
        { length: 7 },
        (_, index) => `https://storage.example/${index}.jpg`
      );
      const { values } = importToFormStart(makeResult({ prefill: { images } }), null, options);

      expect(values.images).toEqual(images.slice(0, 5));
    });

    it('leaves the cover empty when the result only holds the default image', () => {
      const { values, review } = importToFormStart(
        makeResult({
          prefill: { images: ['https://storage.example/default.jpg'] },
          hints: { defaultImage: true },
        }),
        null,
        options
      );

      expect(values.images).toEqual([]);
      expect(review.noImage).toBe(true);
    });

    it('reads a result without the default image value as real images', () => {
      const { values, review } = importToFormStart(makeResult(), null, options);

      expect(values.images).toHaveLength(2);
      expect(review.noImage).toBe(false);
    });

    it('says there is no image when the result has none at all', () => {
      const { review } = importToFormStart(makeResult({ prefill: { images: [] } }), null, options);

      expect(review.noImage).toBe(true);
    });
  });

  describe('dates', () => {
    const second = makeOccurrence({
      label: 'Session 2',
      date: '2027-06-19',
      start: null,
      end: null,
      all_day: true,
      start_time: '2027-06-18T22:00:00.000Z',
      end_time: null,
      unverified: ['date'],
    });

    it('copies the chosen occurrence over the first one', () => {
      const result = makeResult({
        occurrences: [makeOccurrence({ unverified: ['time'] }), second],
        hints: { unverified: ['time'] },
      });

      const { values, review } = importToFormStart(result, 1, options);

      expect(values.start_time).toBe('2027-06-18T22:00:00.000Z');
      expect(values.end_time).toBe('');
      expect(values.all_day).toBe(true);
      expect(review.unverified).toEqual(['date']);
    });

    it('takes the marks of the first occurrence when that one is chosen', () => {
      const result = makeResult({
        occurrences: [makeOccurrence({ unverified: ['time'] }), second],
        hints: { unverified: ['time'] },
      });

      const { values, review } = importToFormStart(result, 0, options);

      expect(values.start_time).toBe('2027-06-12T12:00:00.000Z');
      expect(values).not.toHaveProperty('all_day');
      expect(review.unverified).toEqual(['time']);
    });

    it.each([null, 7, -1, 1.5, Number.NaN])(
      'falls back to the first occurrence for the choice %p',
      (choice) => {
        const result = makeResult({ occurrences: [makeOccurrence(), second] });

        expect(importToFormStart(result, choice, options).values.start_time).toBe(
          '2027-06-12T12:00:00.000Z'
        );
      }
    );

    it('fills an all day event with no hour: the day at Brussels midnight, no end', () => {
      const result = makeResult({
        prefill: { start_time: '2027-06-18T22:00:00.000Z', end_time: null, all_day: true },
        occurrences: [second],
      });

      const { values } = importToFormStart(result, null, options);

      expect(values.start_time).toBe('2027-06-18T22:00:00.000Z');
      expect(values.end_time).toBe('');
      expect(values.all_day).toBe(true);
    });

    it('keeps the last day of an all day event that spans several days', () => {
      const span = makeOccurrence({
        date: '2027-06-18',
        start: null,
        end_date: '2027-06-20',
        end: null,
        all_day: true,
        start_time: '2027-06-17T22:00:00.000Z',
        end_time: '2027-06-19T22:00:00.000Z',
      });

      const { values } = importToFormStart(makeResult({ occurrences: [span] }), null, options);

      expect(values).toMatchObject({
        start_time: '2027-06-17T22:00:00.000Z',
        end_time: '2027-06-19T22:00:00.000Z',
        all_day: true,
      });
    });

    it('leaves the date empty when the post gave none', () => {
      const result = makeResult({
        prefill: { start_time: null, end_time: null, all_day: false },
        occurrences: [],
        hints: { missing: ['date'], unverified: ['date', 'time'] },
      });

      const { values, review } = importToFormStart(result, null, options);

      expect(values.start_time).toBe('');
      expect(values.end_time).toBe('');
      expect(values).not.toHaveProperty('all_day');
      expect(review.unverified).toEqual([]);
    });

    it('uses the prefill dates and marks when the occurrences are missing', () => {
      const result = makeResult({
        prefill: { start_time: '2027-06-18T22:00:00.000Z', end_time: null, all_day: true },
        occurrences: [],
        hints: { unverified: ['date', 'city'] },
      });

      const { values, review } = importToFormStart(result, null, options);

      expect(values).toMatchObject({ start_time: '2027-06-18T22:00:00.000Z', all_day: true });
      expect(review.unverified).toEqual(['date', 'city']);
    });
  });

  describe('place', () => {
    it('turns an empty postal code into null, which the form reads as not chosen', () => {
      const { values } = importToFormStart(
        makeResult({ prefill: { postal_code: '' } }),
        null,
        options
      );

      expect(values.postal_code).toBeNull();
      expect(values.city).toBe('Bruxelles');
    });

    it('leaves the place empty when the country is not supported, and says so', () => {
      const { values, review } = importToFormStart(
        makeResult({
          prefill: {
            street_address: 'Alexanderplatz 1',
            city: 'Berlin',
            postal_code: '',
            country: '',
          },
          hints: { countryUnsupported: true, unverified: ['street_address', 'city'] },
        }),
        null,
        options
      );

      expect(values).toMatchObject({
        street_address: '',
        city: '',
        postal_code: null,
        country: '',
      });
      expect(review.placeLeftOut).toBe(true);
      expect(review.unverified).toEqual([]);
    });

    it('handles France like an unsupported country while France is off in the app', () => {
      const france = makeResult({
        prefill: {
          street_address: 'Place de la République',
          city: 'Paris',
          postal_code: '75011',
          country: 'france',
        },
      });

      const off = importToFormStart(france, null, { franceEnabled: false });
      expect(off.values).toMatchObject({
        street_address: '',
        city: '',
        postal_code: null,
        country: '',
      });
      expect(off.review.placeLeftOut).toBe(true);

      const on = importToFormStart(france, null, { franceEnabled: true });
      expect(on.values).toMatchObject({
        street_address: 'Place de la République',
        city: 'Paris',
        postal_code: '75011',
        country: 'france',
      });
      expect(on.review.placeLeftOut).toBe(false);
    });

    it('keeps a place whose country the post did not give', () => {
      const { values, review } = importToFormStart(
        makeResult({ prefill: { country: '' } }),
        null,
        options
      );

      expect(values).toMatchObject({
        street_address: 'Place de la Monnaie',
        city: 'Bruxelles',
        postal_code: '1000',
        country: '',
      });
      expect(review.placeLeftOut).toBe(false);
    });

    it('drops a country it does not know and keeps the rest', () => {
      const { values, review } = importToFormStart(
        makeResult({ prefill: { country: 'germany' } }),
        null,
        options
      );

      expect(values.country).toBe('');
      expect(values.city).toBe('Bruxelles');
      expect(review.placeLeftOut).toBe(false);
    });

    it('reports nothing left out when the post gave no place', () => {
      const { values, review } = importToFormStart(
        makeResult({
          prefill: { street_address: '', city: '', postal_code: '', country: '' },
          hints: { countryUnsupported: true },
        }),
        null,
        options
      );

      expect(values.postal_code).toBeNull();
      expect(review.placeLeftOut).toBe(false);
    });

    it('marks only the place values that the form really holds', () => {
      const { review } = importToFormStart(
        makeResult({
          prefill: { postal_code: '' },
          hints: { unverified: ['street_address', 'postal_code', 'city'] },
        }),
        null,
        options
      );

      expect(review.unverified).toEqual(['street_address', 'city']);
    });
  });

  it('passes the other hints on', () => {
    const { review } = importToFormStart(
      makeResult({ hints: { notAnEvent: true, pastDatesDropped: true } }),
      null,
      options
    );

    expect(review.notAnEvent).toBe(true);
    expect(review.pastDatesDropped).toBe(true);
  });
});

describe('importMarks', () => {
  const start = importToFormStart(
    makeResult({
      occurrences: [makeOccurrence({ unverified: ['date', 'time'] })],
      hints: { unverified: ['date', 'time', 'street_address', 'postal_code', 'city'] },
    }),
    null,
    options
  );
  const form = { ...start.values };

  it('marks everything read from an image while nothing has changed', () => {
    expect(importMarks(start, form)).toEqual({
      fields: ['date', 'time', 'street_address', 'postal_code', 'city'],
      when: true,
      where: true,
      needsCountry: false,
    });
  });

  it('drops the date mark once the day changes, and keeps the time mark', () => {
    const moved = {
      ...form,
      start_time: '2027-06-13T12:00:00.000Z',
      end_time: '2027-06-13T15:00:00.000Z',
    };

    expect(importMarks(start, moved).fields).toEqual([
      'time',
      'street_address',
      'postal_code',
      'city',
    ]);
  });

  it('drops the time mark once the start or the end time changes, and keeps the date mark', () => {
    const laterStart = { ...form, start_time: '2027-06-12T13:00:00.000Z' };
    const laterEnd = { ...form, end_time: '2027-06-12T16:00:00.000Z' };
    const noEnd = { ...form, end_time: '' };

    expect(importMarks(start, laterStart).fields).not.toContain('time');
    expect(importMarks(start, laterStart).fields).toContain('date');
    expect(importMarks(start, laterEnd).fields).not.toContain('time');
    expect(importMarks(start, noEnd).fields).not.toContain('time');
  });

  it('drops both date marks when the date is cleared', () => {
    const marks = importMarks(start, { ...form, start_time: '', end_time: '' });

    expect(marks.when).toBe(false);
    expect(marks.where).toBe(true);
  });

  it('drops the mark of each place value that changes', () => {
    expect(importMarks(start, { ...form, street_address: 'Grand Place 1' }).fields).not.toContain(
      'street_address'
    );
    expect(importMarks(start, { ...form, postal_code: '1050' }).fields).not.toContain(
      'postal_code'
    );
    expect(importMarks(start, { ...form, city: 'Ixelles' }).fields).not.toContain('city');
  });

  it('has no place mark left once the form wiped the place for another country', () => {
    const wiped = {
      ...form,
      country: 'netherlands',
      street_address: '',
      city: '',
      postal_code: null,
    };

    expect(importMarks(start, wiped).where).toBe(false);
    expect(importMarks(start, wiped).when).toBe(true);
  });

  it('marks nothing that was not read from an image', () => {
    const plain = importToFormStart(makeResult(), null, options);

    expect(importMarks(plain, plain.values)).toEqual({
      fields: [],
      when: false,
      where: false,
      needsCountry: false,
    });
  });

  describe('a place with no country', () => {
    const noCountry = importToFormStart(makeResult({ prefill: { country: '' } }), null, options);

    it('asks for the country while the place is there and no country is chosen', () => {
      expect(importMarks(noCountry, noCountry.values).needsCountry).toBe(true);
    });

    it('stops asking once a country is chosen', () => {
      expect(importMarks(noCountry, { ...noCountry.values, country: 'belgium' }).needsCountry).toBe(
        false
      );
    });

    it('stops asking once the place is gone', () => {
      const emptied = { ...noCountry.values, street_address: '', city: '', postal_code: null };

      expect(importMarks(noCountry, emptied).needsCountry).toBe(false);
    });

    it('does not ask when the place was left out', () => {
      const leftOut = importToFormStart(
        makeResult({ prefill: { country: '' }, hints: { countryUnsupported: true } }),
        null,
        options
      );

      expect(importMarks(leftOut, leftOut.values).needsCountry).toBe(false);
    });
  });
});

describe('importReviewLines', () => {
  const quiet = {
    notAnEvent: false,
    pastDatesDropped: false,
    placeLeftOut: false,
    noImage: false,
    unverified: [],
  };

  it('has no line when there is nothing to report', () => {
    expect(importReviewLines(quiet, [])).toEqual([]);
  });

  it('lists every warning, the not an event one first', () => {
    const lines = importReviewLines(
      { ...quiet, notAnEvent: true, pastDatesDropped: true, placeLeftOut: true, noImage: true },
      ['date', 'street_address']
    );

    expect(lines).toEqual([
      'instagramImport.reviewNotAnEvent',
      'instagramImport.reviewFromImage:{"fields":"instagramImport.fieldDate, instagramImport.fieldStreet"}',
      'instagramImport.reviewPastDropped',
      'instagramImport.reviewCountryUnsupported',
      'instagramImport.reviewNoImage',
    ]);
  });

  it('names each field that was read from an image', () => {
    expect(
      importReviewLines(quiet, ['date', 'time', 'street_address', 'postal_code', 'city'])
    ).toEqual([
      'instagramImport.reviewFromImage:{"fields":"instagramImport.fieldDate, instagramImport.fieldTime, instagramImport.fieldStreet, instagramImport.fieldPostalCode, instagramImport.fieldCity"}',
    ]);
  });
});

describe('occurrenceSummary', () => {
  it('shows the day and the time range from the strings of the server', () => {
    expect(occurrenceSummary(makeOccurrence(), 'en')).toEqual({
      label: null,
      day: 'Saturday 12 June',
      time: 'createEvent.whenRange:{"start":"14:00","end":"17:00"}',
      fromImage: false,
      spoken: 'Saturday 12 June, createEvent.whenRange:{"start":"14:00","end":"17:00"}',
    });
  });

  it('shows just the start when there is no end', () => {
    expect(occurrenceSummary(makeOccurrence({ end: null, end_time: null }), 'en').time).toBe(
      '14:00'
    );
  });

  it('says all day for a date with no hour', () => {
    const allDay = makeOccurrence({ start: null, end: null, all_day: true, end_time: null });

    expect(occurrenceSummary(allDay, 'en').time).toBe('events.allDay');
  });

  it('names the last day of a span', () => {
    const allDaySpan = makeOccurrence({
      start: null,
      end: null,
      all_day: true,
      end_date: '2027-06-13',
    });
    const timedSpan = makeOccurrence({ end_date: '2027-06-13', end: '02:00' });

    expect(occurrenceSummary(allDaySpan, 'en').time).toBe(
      'events.allDayUntil:{"date":"Sunday 13 June"}'
    );
    expect(occurrenceSummary(timedSpan, 'en').time).toBe(
      'createEvent.whenRange:{"start":"14:00","end":"Sunday 13 June, 02:00"}'
    );
  });

  it('speaks the label, the day, the time and where the date was read', () => {
    const summary = occurrenceSummary(
      makeOccurrence({ label: 'Session 2', end: null, unverified: ['date'] }),
      'en'
    );

    expect(summary.label).toBe('Session 2');
    expect(summary.fromImage).toBe(true);
    expect(summary.spoken).toBe(
      'Session 2, Saturday 12 June, 14:00, instagramImport.pickFromImage'
    );
  });

  it('writes the day in the language of the app', () => {
    expect(occurrenceSummary(makeOccurrence(), 'fr').day).toBe('samedi 12 juin');
    expect(occurrenceSummary(makeOccurrence(), 'nl').day).toBe('zaterdag 12 juni');
  });
});

describe('existingEventHref', () => {
  it('has nowhere to go without an event', () => {
    expect(
      existingEventHref({ existingEventId: null, existingEventStatus: null }, false)
    ).toBeNull();
  });

  it('opens a draft in the draft editor', () => {
    expect(
      existingEventHref({ existingEventId: 'e1', existingEventStatus: 'draft' }, true)
    ).toEqual({
      pathname: '/draft-edit/[id]',
      params: { id: 'e1' },
    });
  });

  it.each(['active', 'past'] as const)('opens a %s event on its page', (status) => {
    expect(
      existingEventHref({ existingEventId: 'e1', existingEventStatus: status }, false)
    ).toEqual({
      pathname: '/event/[id]',
      params: { id: 'e1' },
    });
  });

  it('goes by the events the app knows when an older backend gives no status', () => {
    expect(
      existingEventHref({ existingEventId: 'e1', existingEventStatus: null }, true)?.pathname
    ).toBe('/event/[id]');
    expect(
      existingEventHref({ existingEventId: 'e1', existingEventStatus: null }, false)?.pathname
    ).toBe('/draft-edit/[id]');
  });
});

describe('formatRetryTime', () => {
  const at = (hours: number, minutes: number, seconds = 0) =>
    new Date(2026, 11, 13, hours, minutes, seconds).getTime();

  it('shows the time on the clock of the phone, in 24 hours', () => {
    expect(formatRetryTime(at(14, 32))).toBe('14:32');
    expect(formatRetryTime(at(9, 5))).toBe('09:05');
  });

  it('rounds up to the next minute, so the time shown is never too early', () => {
    expect(formatRetryTime(at(14, 31, 20))).toBe('14:32');
    expect(formatRetryTime(at(23, 59, 1))).toBe('00:00');
  });
});
