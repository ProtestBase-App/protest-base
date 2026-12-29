import { Event } from '@/types/event.types';

export type TriageDecision = 'published' | 'rescheduled' | 'deleted' | 'skipped';

export interface PendingDelete {
  event: Event;
  index: number;
}

export interface TriageState {
  queue: Event[];
  index: number;
  total: number;
  decisions: Record<string, TriageDecision>;
  pendingDelete: PendingDelete | null;
  pendingDate: Record<string, string>;
}

export type TriageAction =
  | { type: 'init'; queue: Event[] }
  | { type: 'setDate'; id: string; isoDate: string }
  | { type: 'decide'; id: string; decision: Exclude<TriageDecision, 'deleted'> }
  | { type: 'deleteDeferred' }
  | { type: 'undoDelete' }
  | { type: 'clearPendingDelete' };

export function createTriageState(queue: Event[] = []): TriageState {
  return {
    queue,
    index: 0,
    total: queue.length,
    decisions: {},
    pendingDelete: null,
    pendingDate: {},
  };
}

export function triageReducer(state: TriageState, action: TriageAction): TriageState {
  switch (action.type) {
    case 'init':
      return createTriageState(action.queue);

    case 'setDate':
      return {
        ...state,
        pendingDate: { ...state.pendingDate, [action.id]: action.isoDate },
      };

    case 'decide':
      return {
        ...state,
        decisions: { ...state.decisions, [action.id]: action.decision },
        index: state.index + 1,
      };

    case 'deleteDeferred': {
      const event = state.queue[state.index];
      if (!event) return state;
      const queue = [...state.queue];
      queue.splice(state.index, 1);
      return {
        ...state,
        queue,
        index: state.index,
        decisions: { ...state.decisions, [event.$id]: 'deleted' },
        pendingDelete: { event, index: state.index },
      };
    }

    case 'undoDelete': {
      if (!state.pendingDelete) return state;
      const { event, index } = state.pendingDelete;
      const queue = [...state.queue];
      queue.splice(index, 0, event);
      const decisions = { ...state.decisions };
      delete decisions[event.$id];
      return { ...state, queue, index, decisions, pendingDelete: null };
    }

    case 'clearPendingDelete':
      return { ...state, pendingDelete: null };

    default:
      return state;
  }
}

export function currentDraft(state: TriageState): Event | null {
  return state.queue[state.index] ?? null;
}

export function isQueueCleared(state: TriageState): boolean {
  return state.index >= state.queue.length;
}

export function decidedCount(state: TriageState): number {
  return Object.keys(state.decisions).length;
}

export interface TriageSummary {
  published: number;
  rescheduled: number;
  deleted: number;
  skipped: number;
}

export function summarizeDecisions(state: TriageState): TriageSummary {
  const summary: TriageSummary = { published: 0, rescheduled: 0, deleted: 0, skipped: 0 };
  for (const decision of Object.values(state.decisions)) {
    summary[decision] += 1;
  }
  return summary;
}

export function skippedIds(state: TriageState): string[] {
  return Object.entries(state.decisions)
    .filter(([, decision]) => decision === 'skipped')
    .map(([id]) => id);
}
