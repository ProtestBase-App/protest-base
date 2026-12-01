jest.mock('@/hooks/useColorScheme', () => ({ useColorScheme: jest.fn(() => 'light') }));
jest.mock('@/utils/i18n', () => ({
  t: jest.fn((key: string, options?: { count?: number }) =>
    options?.count === undefined ? key : `${key}:${options.count}`
  ),
}));
jest.mock('@/services/mfa.service', () => ({
  verifyMfaCode: jest.fn(),
  getMfaPasskeyOptions: jest.fn(),
  verifyMfaPasskey: jest.fn(),
}));
jest.mock('@/utils/passkey', () => ({
  ...jest.requireActual('@/utils/passkey'),
  deviceMaySupportPasskeys: jest.fn(() => true),
  getPasskeyAssertion: jest.fn(),
}));

import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import MfaChallengeStep from '@/components/auth/MfaChallengeStep';
import { getMfaPasskeyOptions, verifyMfaCode, verifyMfaPasskey } from '@/services/mfa.service';
import type { MfaChallenge } from '@/types/mfa.types';
import { AuthError } from '@/utils/authError';
import { deviceMaySupportPasskeys, getPasskeyAssertion, PasskeyError } from '@/utils/passkey';

const mockVerify = verifyMfaCode as jest.Mock;
const mockPasskeyOptions = getMfaPasskeyOptions as jest.Mock;
const mockVerifyPasskey = verifyMfaPasskey as jest.Mock;
const mockAssertion = getPasskeyAssertion as jest.Mock;
const mockDeviceSupport = deviceMaySupportPasskeys as jest.Mock;

const challenge: MfaChallenge = { challengeId: 'c'.repeat(43), methods: ['totp'], expiresIn: 300 };
const user = { $id: 'user-1', email: 'organizer@example.org' };

function renderStep(overrides: Partial<MfaChallenge> = {}) {
  const onSignedIn = jest.fn();
  const onRestart = jest.fn();
  const onBusyChange = jest.fn();
  render(
    <MfaChallengeStep
      challenge={{ ...challenge, ...overrides }}
      onSignedIn={onSignedIn}
      onRestart={onRestart}
      onBusyChange={onBusyChange}
    />
  );
  return { onSignedIn, onRestart, onBusyChange };
}

function enterCode(code: string) {
  fireEvent.changeText(screen.getByTestId('mfa-challenge-input'), code);
  fireEvent.press(screen.getByTestId('mfa-challenge-submit'));
}

describe('MfaChallengeStep', () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDeviceSupport.mockReturnValue(true);
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    alertSpy.mockRestore();
    jest.useRealTimers();
  });

  it('signs in with the code from the authenticator app', async () => {
    mockVerify.mockResolvedValueOnce({ user });
    const { onSignedIn } = renderStep();

    expect(screen.getByText('mfa.challengeTitle')).toBeTruthy();
    enterCode('123456');

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith({ user }));
    expect(mockVerify).toHaveBeenCalledWith(challenge.challengeId, 'totp', '123456');
  });

  it('offers the authenticator as with ["totp"] when the backend also lists passkeys', async () => {
    mockVerify.mockResolvedValueOnce({ user });
    const { onSignedIn } = renderStep({ methods: ['totp', 'webauthn'] });

    expect(screen.getByText('mfa.challengeTitle')).toBeTruthy();
    expect(screen.getByTestId('mfa-challenge-passkey')).toBeTruthy();
    // Recovery codes stay one tap away, as with ["totp"].
    expect(screen.getByTestId('mfa-challenge-switch')).toBeTruthy();
    enterCode('123456');

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith({ user }));
    expect(mockVerify).toHaveBeenCalledWith(challenge.challengeId, 'totp', '123456');
  });

  it('signs in with a recovery code and passes on how many are left', async () => {
    mockVerify.mockResolvedValueOnce({ user, recoveryCodesRemaining: 1 });
    const { onSignedIn } = renderStep();

    fireEvent.press(screen.getByTestId('mfa-challenge-switch'));
    enterCode('ABCDE-23456');

    await waitFor(() =>
      expect(onSignedIn).toHaveBeenCalledWith({ user, recoveryCodesRemaining: 1 })
    );
    expect(mockVerify).toHaveBeenCalledWith(challenge.challengeId, 'recovery', 'ABCDE23456');
  });

  it('shows a wrong code next to the field and stays', async () => {
    mockVerify.mockRejectedValueOnce(
      new AuthError('That code is incorrect or has expired', {
        code: 'INVALID_MFA_CODE',
        status: 401,
        details: { attemptsRemaining: 4 },
      })
    );
    const { onRestart, onSignedIn } = renderStep();

    enterCode('123456');

    expect(await screen.findByText('mfa.wrongCode mfa.attemptsLeft:4')).toBeTruthy();
    expect(onRestart).not.toHaveBeenCalled();
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('goes back to the password when the backend has dropped the challenge', async () => {
    mockVerify.mockRejectedValueOnce(
      new AuthError('This sign-in has expired.', { code: 'MFA_CHALLENGE_INVALID', status: 401 })
    );
    const { onRestart } = renderStep();

    enterCode('123456');

    await waitFor(() => expect(onRestart).toHaveBeenCalled());
    expect(alertSpy).toHaveBeenCalledWith('mfa.expiredTitle', 'mfa.expiredMessage');
  });

  it('goes back to the password without sending once the challenge has run out', () => {
    jest.useFakeTimers({ now: 1_000_000 });
    const { onRestart } = renderStep({ expiresIn: 300 });

    jest.setSystemTime(1_000_000 + 300_000);
    enterCode('123456');

    expect(mockVerify).not.toHaveBeenCalled();
    expect(onRestart).toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith('mfa.expiredTitle', 'mfa.expiredMessage');
  });

  it('offers the passkey and recovery codes to an account that has just a passkey', () => {
    renderStep({ methods: ['webauthn'] });

    expect(screen.getByTestId('mfa-challenge-passkey')).toBeTruthy();
    expect(screen.getByText('mfa.recoveryCodeLabel')).toBeTruthy();
    expect(screen.queryByTestId('mfa-challenge-switch')).toBeNull();
    expect(screen.queryByTestId('mfa-challenge-passkey-note')).toBeNull();
  });

  it("offers only recovery codes when this phone cannot use the account's passkey", () => {
    mockDeviceSupport.mockReturnValue(false);
    renderStep({ methods: ['webauthn'] });

    expect(screen.queryByTestId('mfa-challenge-passkey')).toBeNull();
    expect(screen.getByText('mfa.passkeyUnsupported')).toBeTruthy();
    expect(screen.getByText('mfa.recoveryCodeLabel')).toBeTruthy();
  });

  // methods: [] is a passkey-only account on a backend that can't run the passkey ceremony.
  it('goes straight to a recovery code when the backend lists no method', async () => {
    mockVerify.mockResolvedValueOnce({ user, recoveryCodesRemaining: 7 });
    const { onSignedIn } = renderStep({ methods: [] });

    expect(screen.getByText('mfa.recoveryCodeLabel')).toBeTruthy();
    expect(screen.queryByText('mfa.codeLabel')).toBeNull();
    expect(screen.queryByText('mfa.challengeIntro')).toBeNull();
    expect(screen.queryByTestId('mfa-challenge-switch')).toBeNull();
    enterCode('ABCDE-23456');

    await waitFor(() =>
      expect(onSignedIn).toHaveBeenCalledWith({ user, recoveryCodesRemaining: 7 })
    );
    expect(mockVerify).toHaveBeenCalledWith(challenge.challengeId, 'recovery', 'ABCDE23456');
  });

  // On a shared account the lock may come from someone else's codes; this person's code is fine.
  it('says how long the account is locked and sends nothing more meanwhile', async () => {
    mockVerify.mockRejectedValueOnce(
      Object.assign(new Error('Too many requests.'), {
        code: 'MFA_LOCKED',
        isRateLimited: true,
        retryAfter: 900,
      })
    );
    const { onRestart, onSignedIn } = renderStep();

    enterCode('123456');

    expect(await screen.findByText('mfa.lockedFor:15')).toBeTruthy();
    fireEvent.press(screen.getByTestId('mfa-challenge-submit'));
    expect(mockVerify).toHaveBeenCalledTimes(1);
    expect(onRestart).not.toHaveBeenCalled();
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('goes back to the password on request', () => {
    const { onRestart } = renderStep();

    fireEvent.press(screen.getByTestId('mfa-back-to-sign-in'));

    expect(onRestart).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('keeps the way back closed while a code is being checked', async () => {
    let answer: (value: { user: typeof user }) => void = () => {};
    mockVerify.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { onRestart, onSignedIn, onBusyChange } = renderStep();

    enterCode('123456');

    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    fireEvent.press(screen.getByTestId('mfa-back-to-sign-in'));
    expect(onRestart).not.toHaveBeenCalled();

    await act(async () => answer({ user }));

    expect(onSignedIn).toHaveBeenCalledWith({ user });
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });

  // The second step carries no session, so the global sign-out never sees this answer.
  it('says the account is disabled and goes back to the password', async () => {
    mockVerify.mockRejectedValueOnce(
      new AuthError('Account is disabled', { code: 'ACCOUNT_DISABLED', status: 403 })
    );
    const { onRestart } = renderStep();

    enterCode('123456');

    await waitFor(() => expect(onRestart).toHaveBeenCalled());
    expect(alertSpy).toHaveBeenCalledWith('session.accountDisabled', 'auth.accountDisabledMessage');
    expect(screen.queryByText('Account is disabled')).toBeNull();
  });

  describe('with a passkey', () => {
    const options = { challenge: 'server-challenge', rpId: 'protestbase.be' };
    const assertion = { id: 'credential-1', rawId: 'credential-1', type: 'public-key' };

    function pressPasskey() {
      fireEvent.press(screen.getByTestId('mfa-challenge-passkey'));
    }

    it('signs in with the passkey', async () => {
      mockPasskeyOptions.mockResolvedValueOnce(options);
      mockAssertion.mockResolvedValueOnce(assertion);
      mockVerifyPasskey.mockResolvedValueOnce({ user });
      const { onSignedIn, onBusyChange } = renderStep({ methods: ['totp', 'webauthn'] });

      pressPasskey();

      await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith({ user }));
      expect(mockPasskeyOptions).toHaveBeenCalledWith(challenge.challengeId);
      expect(mockAssertion).toHaveBeenCalledWith(options);
      expect(mockVerifyPasskey).toHaveBeenCalledWith(challenge.challengeId, assertion);
      expect(onBusyChange).toHaveBeenCalledWith(true);
      expect(onBusyChange).toHaveBeenLastCalledWith(false);
    });

    it('asks the server for a new request on every attempt', async () => {
      mockPasskeyOptions.mockResolvedValue(options);
      mockAssertion.mockRejectedValueOnce(new PasskeyError('failed', 'RequestFailed'));
      mockAssertion.mockResolvedValueOnce(assertion);
      mockVerifyPasskey.mockResolvedValueOnce({ user });
      const { onSignedIn } = renderStep({ methods: ['webauthn'] });

      pressPasskey();
      expect(await screen.findByText('mfa.passkeyFailed')).toBeTruthy();
      pressPasskey();

      await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith({ user }));
      expect(mockPasskeyOptions).toHaveBeenCalledTimes(2);
    });

    it('says nothing when the person closes the system sheet', async () => {
      mockPasskeyOptions.mockResolvedValueOnce(options);
      mockAssertion.mockRejectedValueOnce(new PasskeyError('cancelled', 'UserCancelled'));
      const { onBusyChange } = renderStep({ methods: ['totp', 'webauthn'] });

      pressPasskey();

      await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false));
      expect(screen.queryByTestId('mfa-challenge-passkey-message')).toBeNull();
      expect(screen.getByTestId('mfa-challenge-passkey')).toBeTruthy();
      expect(mockVerifyPasskey).not.toHaveBeenCalled();
    });

    it.each([
      ['noPasskey', 'mfa.passkeyNotOnDevice'],
      ['unsupported', 'mfa.passkeyUnsupported'],
    ] as const)('leaves the codes when the phone answers %s', async (reason, note) => {
      mockPasskeyOptions.mockResolvedValueOnce(options);
      mockAssertion.mockRejectedValueOnce(new PasskeyError(reason, null));
      renderStep({ methods: ['totp', 'webauthn'] });

      pressPasskey();

      expect(await screen.findByText(note)).toBeTruthy();
      expect(screen.queryByTestId('mfa-challenge-passkey')).toBeNull();
      expect(screen.getByTestId('mfa-challenge-input')).toBeTruthy();
    });

    it('leaves the codes when the account no longer has a passkey', async () => {
      mockPasskeyOptions.mockRejectedValueOnce(
        new AuthError('No passkey is registered', { code: 'MFA_METHOD_NOT_FOUND', status: 404 })
      );
      const { onRestart } = renderStep({ methods: ['totp', 'webauthn'] });

      pressPasskey();

      expect(await screen.findByText('mfa.passkeyUnavailable')).toBeTruthy();
      expect(screen.queryByTestId('mfa-challenge-passkey')).toBeNull();
      expect(onRestart).not.toHaveBeenCalled();
      expect(mockAssertion).not.toHaveBeenCalled();
    });

    it('says the passkey was not accepted, with the attempts left', async () => {
      mockPasskeyOptions.mockResolvedValueOnce(options);
      mockAssertion.mockResolvedValueOnce(assertion);
      mockVerifyPasskey.mockRejectedValueOnce(
        new AuthError('That code is incorrect or has expired', {
          code: 'INVALID_MFA_CODE',
          status: 401,
          details: { attemptsRemaining: 3 },
        })
      );
      renderStep({ methods: ['totp', 'webauthn'] });

      pressPasskey();

      expect(await screen.findByText('mfa.passkeyRejected mfa.attemptsLeft:3')).toBeTruthy();
      expect(screen.queryByText(/mfa\.wrongCode/)).toBeNull();
    });

    it('stops taking codes and the passkey once the account is locked', async () => {
      mockPasskeyOptions.mockResolvedValueOnce(options);
      mockAssertion.mockResolvedValueOnce(assertion);
      mockVerifyPasskey.mockRejectedValueOnce(
        new AuthError('That code is incorrect or has expired', {
          code: 'INVALID_MFA_CODE',
          status: 401,
          details: { attemptsRemaining: 0 },
        })
      );
      renderStep({ methods: ['totp', 'webauthn'] });

      pressPasskey();

      expect(await screen.findByText('mfa.blocked')).toBeTruthy();
      expect(screen.getByTestId('mfa-challenge-passkey')).toBeDisabled();
    });

    it('offers the passkey again once the lock is over', async () => {
      jest.useFakeTimers();
      mockPasskeyOptions.mockRejectedValueOnce(
        Object.assign(new Error('Too many requests.'), {
          code: 'MFA_LOCKED',
          isRateLimited: true,
          retryAfter: 60,
        })
      );
      renderStep({ methods: ['totp', 'webauthn'], expiresIn: 600 });

      pressPasskey();

      expect(await screen.findByText(/mfa\.lockedFor/)).toBeTruthy();
      expect(screen.getByTestId('mfa-challenge-passkey')).toBeDisabled();
      await act(async () => {
        jest.advanceTimersByTime(61_000);
      });
      expect(screen.getByTestId('mfa-challenge-passkey')).toBeEnabled();
    });

    it('goes back to the password when the challenge has run out', async () => {
      mockPasskeyOptions.mockRejectedValueOnce(
        new AuthError('This step has expired', { code: 'MFA_CHALLENGE_INVALID', status: 401 })
      );
      const { onRestart } = renderStep({ methods: ['totp', 'webauthn'] });

      pressPasskey();

      await waitFor(() => expect(onRestart).toHaveBeenCalled());
      expect(alertSpy).toHaveBeenCalledWith('mfa.expiredTitle', 'mfa.expiredMessage');
    });
  });
});
