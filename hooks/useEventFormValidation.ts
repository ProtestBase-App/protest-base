import { useState } from 'react';

import type { EventFormErrors, EventFormIntent, EventFormIssue } from '@/types/eventForm.types';

const NO_ISSUES: EventFormIssue[] = [];

export interface RefusedSubmit {
  intent: EventFormIntent;
  issues: EventFormIssue[];
}

export interface EventFormValidation {
  issues: EventFormIssue[];
  errors: EventFormErrors;
  refused: RefusedSubmit | null;
  check: (intent: EventFormIntent) => boolean;
}

export function useEventFormValidation(
  validate: (intent: EventFormIntent) => EventFormIssue[]
): EventFormValidation {
  const [refused, setRefused] = useState<RefusedSubmit | null>(null);

  const issues = refused ? validate(refused.intent) : NO_ISSUES;
  const errors: EventFormErrors = Object.fromEntries(
    issues.map((issue) => [issue.field, issue.message])
  );

  const check = (intent: EventFormIntent) => {
    const found = validate(intent);
    setRefused(found.length > 0 ? { intent, issues: found } : null);
    return found.length === 0;
  };

  return { issues, errors, refused, check };
}
