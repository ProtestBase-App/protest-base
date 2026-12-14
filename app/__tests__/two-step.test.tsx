jest.mock('@/hooks/useColorScheme', () => ({ useColorScheme: jest.fn().mockReturnValue('light') }));
jest.mock('@/utils/i18n', () => ({
  t: jest.fn((key: string, options?: { count?: number }) =>
    options?.count === undefined ? key : `${key}:${options.count}`
  ),
}));
jest.mock('@/services/mfa.service', () => ({
  getMfaOverview: jest.fn(),
  reauthenticate: jest.fn(),
  reauthenticateWithPasskey: jest.fn(),
  getReauthPasskeyOptions: jest.fn(),
  startTotpSetup: jest.fn(),
  confirmTotpSetup: jest.fn(),
  getPasskeyRegistrationOptions: jest.fn(),
  registerPasskey: jest.fn(),
  removeMfaMethod: jest.fn(),
  regenerateRecoveryCodes: jest.fn(),
}));
jest.mock('@/utils/passkey', () => ({
  ...jest.requireActual('@/utils/passkey'),
  deviceMaySupportPasskeys: jest.fn(() => true),
  getPasskeyAssertion: jest.fn(),
  createPasskey: jest.fn(),
}));

import React from 'react';
import { Alert, type AlertButton } from 'react-native';
import { renderWithProviders, fireEvent, waitFor } from '@/test-utils/render';
import TwoStepScreen from '@/app/(tabs)/(more)/two-step';
import {
  confirmTotpSetup,
  getMfaOverview,
  getPasskeyRegistrationOptions,
  getReauthPasskeyOptions,
  reauthenticate,
  reauthenticateWithPasskey,
  regenerateRecoveryCodes,
  registerPasskey,
  removeMfaMethod,
  startTotpSetup,
} from '@/services/mfa.service';
import type { MfaMethodView, MfaOverview } from '@/types/mfa.types';
import { t } from '@/utils/i18n';
import { AuthError } from '@/utils/authError';
import { createPasskey, getPasskeyAssertion, PasskeyError } from '@/utils/passkey';

const mockOverview = getMfaOverview as jest.Mock;
const mockReauth = reauthenticate as jest.Mock;
const PROOF = 'p'.repeat(43);

const totp: MfaMethodView = {
  id: 'totp-1',
  type: 'totp',
  label: null,
  confirmed: true,
  createdAt: '2026-11-01T10:00:00Z',
  lastUsedAt: null,
};
const passkey: MfaMethodView = {
  id: 'passkey-1',
  type: 'webauthn',
  label: null,
  confirmed: true,
  createdAt: '2026-11-20T10:00:00Z',
  lastUsedAt: null,
  passkey: { deviceType: 'multiDevice', backedUp: true, transports: ['internal'] },
};
const pending: MfaMethodView = { ...totp, id: 'totp-pending', confirmed: false };

function overviewWith(methods: MfaMethodView[], recoveryCodesRemaining = 8): MfaOverview {
  return {
    methods,
    recoveryCodesRemaining,
    policy: { policy: 'optional', required: false, requiredFrom: null },
  };
}

const setup = {
  methodId: 'totp-2',
  otpauthUri: 'otpauth://totp/ProtestBase:organizer',
  manualKey: 'ABCDEFGHIJKLMNOP',
  qrDataUri: '',
};

function renderScreen(features: { passkeys?: boolean; passkeysStandalone?: boolean } = {}) {
  return renderWithProviders(<TwoStepScreen />, {
    providerOverrides: {
      globalContext: { userLanguage: 'en' },
      versionCheckContext: {
        features: {
          recurringEvents: false,
          mfa: true,
          passkeys: features.passkeys ?? true,
          passkeysStandalone: features.passkeysStandalone ?? false,
        },
      },
    },
  });
}

function pressAlertButton(label: string) {
  const call = (Alert.alert as jest.Mock).mock.calls.at(-1);
  const buttons = (call?.[2] ?? []) as AlertButton[];
  const button = buttons.find((b) => b.text === label);
  if (!button?.onPress) throw new Error(`No alert button ${label}`);
  button.onPress();
}

async function enterPassword(utils: ReturnType<typeof renderScreen>, password = 'secret') {
  fireEvent.changeText(await utils.findByTestId('two-step-password'), password);
  fireEvent.press(utils.getByTestId('two-step-password-continue'));
}

async function enterCode(utils: ReturnType<typeof renderScreen>, code = '123456') {
  fireEvent.changeText(await utils.findByTestId('mfa-reauth-input'), code);
  fireEvent.press(utils.getByTestId('mfa-reauth-submit'));
}

describe('TwoStepScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  it('lists the confirmed methods with the recovery codes left', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp, passkey, pending], 6));
    const utils = renderScreen();

    expect(await utils.findByTestId('two-step-method-totp-1')).toBeTruthy();
    expect(utils.getByTestId('two-step-method-passkey-1')).toBeTruthy();
    expect(utils.queryByTestId('two-step-method-totp-pending')).toBeNull();
    expect(utils.getByText('mfa.recoveryCodesLeft:6')).toBeTruthy();
    expect(utils.getByText('mfa.passkeySynced · mfa.addedOn')).toBeTruthy();
    expect(utils.getByTestId('two-step-add-passkey')).toBeTruthy();
  });

  it('tells two authenticator apps apart without names: time added and last use', async () => {
    const usedToday: MfaMethodView = {
      ...totp,
      id: 'totp-a',
      createdAt: '2026-12-01T09:00:00Z',
      lastUsedAt: new Date().toISOString(),
    };
    const neverUsed: MfaMethodView = {
      ...totp,
      id: 'totp-b',
      createdAt: '2026-12-01T13:30:00Z',
      lastUsedAt: null,
    };
    const usedBefore: MfaMethodView = { ...passkey, lastUsedAt: '2026-11-15T10:00:00Z' };
    mockOverview.mockResolvedValue(overviewWith([usedToday, neverUsed, usedBefore]));
    const utils = renderScreen();

    expect(await utils.findByTestId('two-step-method-totp-a')).toBeTruthy();
    expect(utils.getAllByText('mfa.addedOnAt')).toHaveLength(2);
    expect(utils.getByText('mfa.passkeySynced · mfa.addedOn')).toBeTruthy();
    expect(utils.getByTestId('two-step-last-used-totp-a')).toHaveTextContent('mfa.lastUsedToday');
    expect(utils.getByTestId('two-step-last-used-totp-b')).toHaveTextContent('mfa.notUsedYet');
    expect(utils.getByTestId('two-step-last-used-passkey-1')).toHaveTextContent('mfa.lastUsedOn');
    expect(t).toHaveBeenCalledWith(
      'mfa.addedOnAt',
      expect.objectContaining({ date: expect.any(String), time: expect.any(String) })
    );
    expect(utils.getByTestId('two-step-remove-totp-a').props.accessibilityLabel).toBe(
      'mfa.remove mfa.methodAuthenticator, mfa.addedOnAt'
    );
  });

  it('offers a passkey only next to an authenticator app while passkeys cannot stand alone', async () => {
    mockOverview.mockResolvedValue(overviewWith([]));
    const utils = renderScreen();

    expect(await utils.findByText('mfa.settingsOff')).toBeTruthy();
    expect(utils.queryByTestId('two-step-add-passkey')).toBeNull();
    expect(utils.queryByTestId('two-step-new-codes')).toBeNull();
  });

  it('hides passkeys when the backend has them off', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp]));
    const utils = renderScreen({ passkeys: false });

    expect(await utils.findByTestId('two-step-add-totp')).toBeTruthy();
    expect(utils.queryByTestId('two-step-add-passkey')).toBeNull();
  });

  it('shows the error and loads again on request', async () => {
    mockOverview.mockRejectedValueOnce(new Error('Network Error'));
    mockOverview.mockResolvedValueOnce(overviewWith([totp]));
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-retry'));

    expect(await utils.findByTestId('two-step-method-totp-1')).toBeTruthy();
  });

  it('adds an authenticator app after the password and a code', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp]));
    mockReauth.mockResolvedValueOnce(PROOF);
    (startTotpSetup as jest.Mock).mockResolvedValueOnce(setup);
    (confirmTotpSetup as jest.Mock).mockResolvedValueOnce({ otherSessionsRevoked: 0 });
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-add-totp'));
    await enterPassword(utils);
    await enterCode(utils);

    await waitFor(() => expect(startTotpSetup).toHaveBeenCalledWith(PROOF));
    expect(mockReauth).toHaveBeenCalledWith('secret', 'totp', '123456');
    fireEvent.changeText(await utils.findByTestId('mfa-enroll-input'), '654321');
    fireEvent.press(utils.getByTestId('mfa-enroll-submit'));

    await waitFor(() => expect(confirmTotpSetup).toHaveBeenCalledWith('totp-2', '654321'));
    expect(await utils.findByText('mfa.noticeAuthenticatorAdded')).toBeTruthy();
    expect(mockOverview).toHaveBeenCalledTimes(2);
  });

  it('turns two-step verification on with the password alone and shows the recovery codes', async () => {
    mockOverview.mockResolvedValue(overviewWith([]));
    mockReauth.mockResolvedValueOnce(PROOF);
    (startTotpSetup as jest.Mock).mockResolvedValueOnce(setup);
    (confirmTotpSetup as jest.Mock).mockResolvedValueOnce({
      recoveryCodes: ['AAAAA-BBBBB', 'CCCCC-DDDDD'],
      otherSessionsRevoked: 1,
    });
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-add-totp'));
    await enterPassword(utils);

    await waitFor(() => expect(mockReauth).toHaveBeenCalledWith('secret'));
    fireEvent.changeText(await utils.findByTestId('mfa-enroll-input'), '654321');
    fireEvent.press(utils.getByTestId('mfa-enroll-submit'));

    expect(await utils.findByText('AAAAA-BBBBB')).toBeTruthy();
  });

  it('asks for the password again when it was wrong', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp]));
    mockReauth.mockRejectedValueOnce(
      new AuthError('Invalid email or password', { code: 'INVALID_CREDENTIALS', status: 401 })
    );
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-add-totp'));
    await enterPassword(utils, 'wrong');
    await enterCode(utils);

    expect(await utils.findByText('account.incorrectPassword')).toBeTruthy();
    expect(utils.getByTestId('two-step-password')).toBeTruthy();
    expect(utils.getByTestId('two-step-password').props.maxLength).toBe(128);
    expect(startTotpSetup).not.toHaveBeenCalled();
  });

  it('removes a method after confirming and says other devices were signed out', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp, passkey]));
    mockReauth.mockResolvedValueOnce(PROOF);
    (removeMfaMethod as jest.Mock).mockResolvedValueOnce({
      remainingFactors: 1,
      otherSessionsRevoked: 2,
    });
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-remove-passkey-1'));
    pressAlertButton('mfa.remove');
    await enterPassword(utils);
    await enterCode(utils);

    await waitFor(() => expect(removeMfaMethod).toHaveBeenCalledWith('passkey-1', PROOF));
    expect(await utils.findByText('mfa.noticeRemoved mfa.noticeOtherSessions')).toBeTruthy();
  });

  it('explains when the last method cannot be removed', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp]));
    mockReauth.mockResolvedValueOnce(PROOF);
    (removeMfaMethod as jest.Mock).mockRejectedValueOnce(
      new AuthError('Add another method first', { code: 'MFA_LAST_FACTOR_REQUIRED', status: 409 })
    );
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-remove-totp-1'));
    pressAlertButton('mfa.remove');
    await enterPassword(utils);
    await enterCode(utils);

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenLastCalledWith('common.error', 'mfa.lastFactorRequired')
    );
  });

  it('adds a passkey after stepping up with an existing passkey', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp, passkey]));
    const requestOptions = { challenge: 'c', rpId: 'protestbase.be' };
    const creationOptions = {
      challenge: 'c2',
      rp: { id: 'protestbase.be', name: 'ProtestBase' },
      user: { id: 'u', name: 'organizer@example.org', displayName: 'Organizer' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    };
    (getReauthPasskeyOptions as jest.Mock).mockResolvedValueOnce(requestOptions);
    (getPasskeyAssertion as jest.Mock).mockResolvedValueOnce({ id: 'credential-1' });
    (reauthenticateWithPasskey as jest.Mock).mockResolvedValueOnce(PROOF);
    (getPasskeyRegistrationOptions as jest.Mock).mockResolvedValueOnce(creationOptions);
    (createPasskey as jest.Mock).mockResolvedValueOnce({ id: 'credential-2' });
    (registerPasskey as jest.Mock).mockResolvedValueOnce({ otherSessionsRevoked: 0 });
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-add-passkey'));
    await enterPassword(utils);
    fireEvent.press(await utils.findByTestId('mfa-reauth-passkey'));

    await waitFor(() => expect(registerPasskey).toHaveBeenCalledWith({ id: 'credential-2' }));
    expect(reauthenticateWithPasskey).toHaveBeenCalledWith('secret', { id: 'credential-1' });
    expect(getPasskeyRegistrationOptions).toHaveBeenCalledWith(PROOF);
    expect(createPasskey).toHaveBeenCalledWith(creationOptions);
    expect(await utils.findByText('mfa.noticePasskeyAdded')).toBeTruthy();
  });

  it('offers the creation again after a closed sheet, without a new step-up', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp]));
    const creationOptions = {
      challenge: 'c2',
      rp: { id: 'protestbase.be', name: 'ProtestBase' },
      user: { id: 'u', name: 'organizer@example.org', displayName: 'Organizer' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    };
    mockReauth.mockResolvedValueOnce(PROOF);
    (getPasskeyRegistrationOptions as jest.Mock).mockResolvedValueOnce(creationOptions);
    (createPasskey as jest.Mock)
      .mockRejectedValueOnce(new PasskeyError('cancelled', 'UserCancelled'))
      .mockResolvedValueOnce({ id: 'credential-2' });
    (registerPasskey as jest.Mock).mockResolvedValueOnce({ otherSessionsRevoked: 0 });
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-add-passkey'));
    await enterPassword(utils);
    await enterCode(utils);
    expect(await utils.findByText('common.tryAgain')).toBeTruthy();
    expect(utils.queryByText('mfa.createPasskey')).toBeNull();
    fireEvent.press(await utils.findByTestId('two-step-passkey-retry'));

    await waitFor(() => expect(registerPasskey).toHaveBeenCalled());
    expect(createPasskey).toHaveBeenCalledTimes(2);
    expect(mockReauth).toHaveBeenCalledTimes(1);
    expect(getPasskeyRegistrationOptions).toHaveBeenCalledTimes(1);
  });

  it('says "Create passkey" while the first sheet is open, not "Try again"', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp]));
    mockReauth.mockResolvedValueOnce(PROOF);
    (getPasskeyRegistrationOptions as jest.Mock).mockResolvedValueOnce({
      challenge: 'c3',
      rp: { id: 'protestbase.be', name: 'ProtestBase' },
      user: { id: 'u', name: 'organizer@example.org', displayName: 'Organizer' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    });
    (createPasskey as jest.Mock).mockReturnValueOnce(new Promise(() => {}));
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-add-passkey'));
    await enterPassword(utils);
    await enterCode(utils);

    expect(await utils.findByText('mfa.createPasskey')).toBeTruthy();
    expect(utils.queryByText('common.tryAgain')).toBeNull();
    expect(utils.getByText('mfa.addPasskeyIntro')).toBeTruthy();
  });

  it('offers an authenticator app with the same proof when a passkey needs one first', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp]));
    mockReauth.mockResolvedValueOnce(PROOF);
    (getPasskeyRegistrationOptions as jest.Mock).mockRejectedValueOnce(
      new AuthError('Set up an authenticator app', {
        code: 'MFA_AUTHENTICATOR_REQUIRED',
        status: 409,
      })
    );
    (startTotpSetup as jest.Mock).mockResolvedValueOnce(setup);
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-add-passkey'));
    await enterPassword(utils);
    await enterCode(utils);
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenLastCalledWith(
        'mfa.authenticatorRequiredTitle',
        'mfa.authenticatorRequiredMessage',
        expect.any(Array)
      )
    );
    pressAlertButton('mfa.addAuthenticator');

    await waitFor(() => expect(startTotpSetup).toHaveBeenCalledWith(PROOF));
    expect(mockReauth).toHaveBeenCalledTimes(1);
  });

  it('shows new recovery codes once confirmed', async () => {
    mockOverview.mockResolvedValue(overviewWith([totp], 2));
    mockReauth.mockResolvedValueOnce(PROOF);
    (regenerateRecoveryCodes as jest.Mock).mockResolvedValueOnce(['EEEEE-FFFFF']);
    const utils = renderScreen();

    fireEvent.press(await utils.findByTestId('two-step-new-codes'));
    pressAlertButton('common.continue');
    await enterPassword(utils);
    await enterCode(utils);

    expect(await utils.findByText('EEEEE-FFFFF')).toBeTruthy();
    expect(regenerateRecoveryCodes).toHaveBeenCalledWith(PROOF);
  });
});
