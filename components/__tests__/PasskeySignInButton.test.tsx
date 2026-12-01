jest.mock('@/hooks/useColorScheme', () => ({ useColorScheme: jest.fn(() => 'light') }));
jest.mock('@/utils/i18n', () => ({ t: jest.fn((key: string) => key) }));
jest.mock('@/services/mfa.service', () => ({
  getPasskeySignInOptions: jest.fn(),
  signInWithPasskey: jest.fn(),
}));
jest.mock('@/utils/passkey', () => ({
  ...jest.requireActual('@/utils/passkey'),
  deviceMaySupportPasskeys: jest.fn(() => true),
  getPasskeyAssertion: jest.fn(),
}));

import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import PasskeySignInButton from '@/components/auth/PasskeySignInButton';
import { getPasskeySignInOptions, signInWithPasskey } from '@/services/mfa.service';
import { AuthError } from '@/utils/authError';
import { deviceMaySupportPasskeys, getPasskeyAssertion, PasskeyError } from '@/utils/passkey';

const mockOptions = getPasskeySignInOptions as jest.Mock;
const mockSignIn = signInWithPasskey as jest.Mock;
const mockAssertion = getPasskeyAssertion as jest.Mock;
const mockDeviceSupport = deviceMaySupportPasskeys as jest.Mock;

const SIGN_IN_ID = 's'.repeat(43);
const options = { challenge: 'server-challenge', rpId: 'protestbase.be' };
const assertion = { id: 'credential-1', rawId: 'credential-1', type: 'public-key' };
const user = { $id: 'user-1', email: 'organizer@example.org' };

function renderButton(props: { disabled?: boolean } = {}) {
  const onSignedIn = jest.fn();
  const onBusyChange = jest.fn();
  render(<PasskeySignInButton onSignedIn={onSignedIn} onBusyChange={onBusyChange} {...props} />);
  return { onSignedIn, onBusyChange };
}

function press() {
  fireEvent.press(screen.getByTestId('btn-sign-in-passkey'));
}

describe('PasskeySignInButton', () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDeviceSupport.mockReturnValue(true);
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  it('signs in with a passkey', async () => {
    mockOptions.mockResolvedValueOnce({ challengeId: SIGN_IN_ID, options });
    mockAssertion.mockResolvedValueOnce(assertion);
    mockSignIn.mockResolvedValueOnce(user);
    const { onSignedIn, onBusyChange } = renderButton();

    press();

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith(user));
    expect(mockAssertion).toHaveBeenCalledWith(options);
    expect(mockSignIn).toHaveBeenCalledWith(SIGN_IN_ID, assertion);
    expect(onBusyChange).toHaveBeenCalledWith(true);
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });

  it('asks for new options on every attempt', async () => {
    mockOptions.mockResolvedValue({ challengeId: SIGN_IN_ID, options });
    mockAssertion.mockRejectedValueOnce(new PasskeyError('failed', 'RequestFailed'));
    mockAssertion.mockResolvedValueOnce(assertion);
    mockSignIn.mockResolvedValueOnce(user);
    const { onSignedIn } = renderButton();

    press();
    expect(await screen.findByText('auth.passkeyFailed')).toBeTruthy();
    press();

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith(user));
    expect(mockOptions).toHaveBeenCalledTimes(2);
  });

  it('says nothing when the person closes the system sheet', async () => {
    mockOptions.mockResolvedValueOnce({ challengeId: SIGN_IN_ID, options });
    mockAssertion.mockRejectedValueOnce(new PasskeyError('cancelled', 'UserCancelled'));
    const { onSignedIn, onBusyChange } = renderButton();

    press();

    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false));
    expect(screen.queryByTestId('passkey-sign-in-message')).toBeNull();
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('points to the email sign-in when this phone has no passkey', async () => {
    mockOptions.mockResolvedValueOnce({ challengeId: SIGN_IN_ID, options });
    mockAssertion.mockRejectedValueOnce(new PasskeyError('noPasskey', 'NoCredentials'));
    renderButton();

    press();

    expect(await screen.findByText('auth.passkeyNoneOnPhone')).toBeTruthy();
    expect(screen.getByTestId('btn-sign-in-passkey')).toBeTruthy();
  });

  it('goes away when the phone cannot use passkeys', async () => {
    mockOptions.mockResolvedValueOnce({ challengeId: SIGN_IN_ID, options });
    mockAssertion.mockRejectedValueOnce(new PasskeyError('unsupported', null));
    renderButton();

    press();

    expect(await screen.findByText('auth.passkeyUnsupported')).toBeTruthy();
    expect(screen.queryByTestId('btn-sign-in-passkey')).toBeNull();
  });

  it('is not shown on a device too old for passkeys', () => {
    mockDeviceSupport.mockReturnValue(false);
    renderButton();

    expect(screen.queryByTestId('btn-sign-in-passkey')).toBeNull();
    expect(screen.queryByTestId('passkey-sign-in-message')).toBeNull();
  });

  it('says the passkey could not sign in when the backend does not accept it', async () => {
    mockOptions.mockResolvedValueOnce({ challengeId: SIGN_IN_ID, options });
    mockAssertion.mockResolvedValueOnce(assertion);
    mockSignIn.mockRejectedValueOnce(
      new AuthError('This passkey could not sign you in.', {
        code: 'PASSKEY_SIGN_IN_FAILED',
        status: 401,
      })
    );
    const { onSignedIn } = renderButton();

    press();

    expect(await screen.findByText('auth.passkeyNotRecognized')).toBeTruthy();
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('says the account is disabled', async () => {
    mockOptions.mockResolvedValueOnce({ challengeId: SIGN_IN_ID, options });
    mockAssertion.mockResolvedValueOnce(assertion);
    mockSignIn.mockRejectedValueOnce(
      new AuthError('Account is disabled', { code: 'ACCOUNT_DISABLED', status: 403 })
    );
    renderButton();

    press();

    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith(
        'session.accountDisabled',
        'auth.accountDisabledMessage'
      )
    );
  });

  it('shows the rate limit when the server asks to slow down', async () => {
    mockOptions.mockRejectedValueOnce(
      Object.assign(new Error('Too many requests.'), {
        code: 'RATE_LIMIT_EXCEEDED',
        isRateLimited: true,
      })
    );
    renderButton();

    press();

    expect(await screen.findByText('errors.rateLimit.loginMessage')).toBeTruthy();
    expect(mockAssertion).not.toHaveBeenCalled();
  });

  it('does nothing while the password sign-in is running', () => {
    renderButton({ disabled: true });

    press();

    expect(mockOptions).not.toHaveBeenCalled();
  });
});
