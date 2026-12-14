import { useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { INSTAGRAM_IMPORT } from '@/constants/InstagramImportConfig';
import { useUserFeatures } from '@/context/UserFeaturesProvider';
import {
  getInstagramImport,
  InstagramImportError,
  startInstagramImport,
} from '@/services/instagramImport.service';
import type {
  InstagramImportFeature,
  InstagramImportResult,
  InstagramImportStage,
  InstagramImportView,
} from '@/types/instagramImport.types';

export type InstagramImportStep =
  | { name: 'link' }
  | { name: 'progress'; stage: InstagramImportStage }
  | { name: 'slow' }
  | { name: 'rateLimited'; retryAt: number; during: 'start' | 'poll' }
  | { name: 'failed'; reason: 'post_unavailable' | 'timeout' | 'unknown' }
  | { name: 'unavailable' }
  | { name: 'existing'; importId: string; result: InstagramImportResult }
  | { name: 'pick'; importId: string; result: InstagramImportResult }
  | { name: 'ready'; importId: string; occurrence: number | null }
  | { name: 'revoked' };

export type InstagramImportLinkError = 'invalid_link' | 'only_posts' | 'link_refused' | 'expired';

export type InstagramImportTrouble = 'network' | 'timeout' | 'unknown';

interface ImportFlowDeps {
  publish: (step: InstagramImportStep) => void;
  setLinkError: (error: InstagramImportLinkError | null) => void;
  setChecking: (checking: boolean) => void;
}

export interface ImportFlowAccess {
  refreshFeatures: () => Promise<InstagramImportFeature | null>;
  markUnavailable: () => void;
}

type SettledView = Exclude<InstagramImportView, { status: 'pending' }>;

function afterExistingNotice(importId: string, result: InstagramImportResult): InstagramImportStep {
  return result.occurrences.length >= 2
    ? { name: 'pick', importId, result }
    : { name: 'ready', importId, occurrence: null };
}

export function createInstagramImportFlow(deps: ImportFlowDeps) {
  let step: InstagramImportStep = { name: 'link' };
  let token = 0;
  let run: { importId: string; startedAt: number } | null = null;
  let link = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  let polling = false;
  let inFlight: number | null = null;
  let active = true;
  let access: ImportFlowAccess = {
    refreshFeatures: async () => 'available',
    markUnavailable: () => {},
  };

  const show = (next: InstagramImportStep) => {
    step = next;
    deps.publish(next);
  };

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const halt = () => {
    polling = false;
    clearTimer();
  };

  const stop = () => {
    token += 1;
    halt();
  };

  const settle = (importId: string, view: SettledView) => {
    halt();
    if (view.status === 'done') {
      show(
        view.result.hints.existingEventId
          ? { name: 'existing', importId, result: view.result }
          : afterExistingNotice(importId, view.result)
      );
    } else if (view.reason === 'temporarily_unavailable') {
      access.markUnavailable();
      show({ name: 'unavailable' });
    } else {
      show({ name: 'failed', reason: view.reason });
    }
  };

  const fail = async (
    error: unknown,
    during: 'start' | 'poll',
    mine: number
  ): Promise<InstagramImportTrouble | null> => {
    const kind = error instanceof InstagramImportError ? error.kind : 'unknown';

    if (kind === 'rate_limited') {
      const seconds =
        (error as InstagramImportError).retryAfterSeconds ??
        INSTAGRAM_IMPORT.rateLimitFallbackSeconds;
      halt();
      show({ name: 'rateLimited', retryAt: Date.now() + seconds * 1000, during });
      return null;
    }
    if (kind === 'unavailable') {
      halt();
      access.markUnavailable();
      show({ name: 'unavailable' });
      return null;
    }
    if (kind === 'not_found') {
      halt();
      const feature = await access.refreshFeatures();
      if (token !== mine) return null;
      if (feature === null) {
        show({ name: 'revoked' });
        return null;
      }
      if (during === 'start') return 'unknown';
      deps.setLinkError('expired');
      show({ name: 'link' });
      return null;
    }
    if (kind === 'invalid_link' || kind === 'only_posts' || kind === 'link_refused') {
      halt();
      deps.setLinkError(kind);
      show({ name: 'link' });
      return null;
    }
    return kind;
  };

  const giveUpIfLate = (): boolean => {
    if (!run || Date.now() - run.startedAt < INSTAGRAM_IMPORT.giveUpAfterMs) return false;
    halt();
    show({ name: 'slow' });
    return true;
  };

  const schedule = (mine: number, delay?: number) => {
    if (token !== mine || !polling || !run) return;
    clearTimer();
    if (!active || giveUpIfLate()) return;

    const elapsed = Date.now() - run.startedAt;
    const interval =
      delay ??
      (elapsed < INSTAGRAM_IMPORT.fastPollWindowMs
        ? INSTAGRAM_IMPORT.fastPollIntervalMs
        : INSTAGRAM_IMPORT.slowPollIntervalMs);
    timer = setTimeout(
      () => {
        timer = null;
        void poll(mine);
      },
      Math.min(interval, INSTAGRAM_IMPORT.giveUpAfterMs - elapsed)
    );
  };

  const poll = async (mine: number) => {
    if (token !== mine || !polling || !run || inFlight === mine || !active) return;
    if (giveUpIfLate()) return;

    const { importId } = run;
    inFlight = mine;
    try {
      const { view, rateLimitRemaining } = await getInstagramImport(importId);
      if (token !== mine) return;
      if (view.status !== 'pending') {
        settle(importId, view);
        return;
      }
      if (step.name !== 'progress' || step.stage !== view.stage) {
        show({ name: 'progress', stage: view.stage });
      }
      if (
        rateLimitRemaining !== null &&
        rateLimitRemaining < INSTAGRAM_IMPORT.rateLimitRemainingFloor
      ) {
        halt();
        show({ name: 'slow' });
        return;
      }
    } catch (error) {
      if (token !== mine) return;
      const trouble = await fail(error, 'poll', mine);
      if (trouble === null) return;
    } finally {
      if (inFlight === mine) inFlight = null;
    }
    schedule(mine);
  };

  const start = async (pasted: string): Promise<InstagramImportTrouble | null> => {
    stop();
    const mine = token;
    link = pasted;
    run = null;
    deps.setLinkError(null);
    show({ name: 'progress', stage: 'fetching' });
    try {
      const importId = await startInstagramImport(pasted);
      if (token !== mine) return null;
      run = { importId, startedAt: Date.now() };
      polling = true;
      schedule(mine, INSTAGRAM_IMPORT.firstPollDelayMs);
      return null;
    } catch (error) {
      if (token !== mine) return null;
      const trouble = await fail(error, 'start', mine);
      if (trouble !== null && token === mine) show({ name: 'link' });
      return trouble;
    }
  };

  const checkAgain = async (): Promise<InstagramImportTrouble | null> => {
    if (!run) return null;
    if (step.name === 'rateLimited' && Date.now() < step.retryAt) return null;

    const mine = token;
    const { importId } = run;
    deps.setChecking(true);
    try {
      const { view } = await getInstagramImport(importId);
      if (token !== mine) return null;
      if (view.status === 'pending') {
        if (step.name !== 'slow') show({ name: 'slow' });
        return null;
      }
      settle(importId, view);
      return null;
    } catch (error) {
      if (token !== mine) return null;
      return await fail(error, 'poll', mine);
    } finally {
      deps.setChecking(false);
    }
  };

  return {
    connect: (next: ImportFlowAccess) => {
      access = next;
    },
    start,
    checkAgain,
    retry: () => start(link),
    cancel: () => {
      stop();
      show({ name: 'link' });
    },
    reset: () => {
      stop();
      run = null;
      link = '';
      deps.setLinkError(null);
      show({ name: 'link' });
    },
    continueAnyway: () => {
      if (step.name === 'existing') show(afterExistingNotice(step.importId, step.result));
    },
    pickOccurrence: (index: number) => {
      if (step.name === 'pick') {
        show({ name: 'ready', importId: step.importId, occurrence: index });
      }
    },
    setActive: (next: boolean) => {
      if (next === active) return;
      active = next;
      if (!active) {
        clearTimer();
      } else if (polling) {
        void poll(token);
      }
    },
    dispose: stop,
  };
}

export type InstagramImportFlow = ReturnType<typeof createInstagramImportFlow>;

type AppStateValue = AppStateStatus | string | null | undefined;

const isForeground = (state: AppStateValue) => state !== 'background' && state !== 'inactive';

export interface UseInstagramImportOptions {
  focused: boolean;
}

export function useInstagramImport({ focused }: UseInstagramImportOptions) {
  const { refreshFeatures, markInstagramImportUnavailable } = useUserFeatures();
  const [step, setStep] = useState<InstagramImportStep>({ name: 'link' });
  const [linkError, setLinkError] = useState<InstagramImportLinkError | null>(null);
  const [checking, setChecking] = useState(false);

  const [flow] = useState(() =>
    createInstagramImportFlow({ publish: setStep, setLinkError, setChecking })
  );

  useEffect(() => {
    flow.connect({
      refreshFeatures: () => refreshFeatures({ force: true }),
      markUnavailable: markInstagramImportUnavailable,
    });
  }, [flow, refreshFeatures, markInstagramImportUnavailable]);

  useEffect(() => {
    const sync = (state: AppStateValue) => flow.setActive(focused && isForeground(state));
    sync(AppState.currentState);
    const subscription = AppState.addEventListener('change', sync);
    return () => subscription.remove();
  }, [flow, focused]);

  useEffect(() => () => flow.dispose(), [flow]);

  return {
    step,
    linkError,
    checking,
    start: flow.start,
    checkAgain: flow.checkAgain,
    retry: flow.retry,
    cancel: flow.cancel,
    reset: flow.reset,
    clearLinkError: () => setLinkError(null),
    refuseLink: () => setLinkError('invalid_link'),
    continueAnyway: flow.continueAnyway,
    pickOccurrence: flow.pickOccurrence,
  };
}
