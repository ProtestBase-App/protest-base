jest.mock('@/hooks/useColorScheme', () => ({ useColorScheme: jest.fn(() => 'light') }));
jest.mock('@/utils/i18n', () => ({ t: jest.fn((key: string) => key) }));
jest.mock('@/services/mfa.service', () => ({
  startTotpSetup: jest.fn(),
  confirmTotpSetup: jest.fn(),
}));
jest.mock('@/utils/urlSafety', () => ({ openTotpSetupUri: jest.fn() }));

import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import BackupAuthenticatorOffer from '@/components/auth/BackupAuthenticatorOffer';
import { confirmTotpSetup, startTotpSetup } from '@/services/mfa.service';
import { AuthError } from '@/utils/authError';

const mockStart = startTotpSetup as jest.Mock;
const mockConfirm = confirmTotpSetup as jest.Mock;
const setup = {
  methodId: 'totp-2',
  otpauthUri: 'otpauth://totp/ProtestBase:organizer',
  manualKey: 'ABCDEFGHIJKLMNOP',
  qrDataUri: '',
};

function renderOffer(
  expiresAt = Date.now() + 300_000,
  reason: 'noPasskeyHere' | 'afterPasskey' = 'afterPasskey'
) {
  const onDone = jest.fn();
  render(
    <BackupAuthenticatorOffer
      proof={{ token: 'proof', expiresAt }}
      reason={reason}
      onDone={onDone}
    />
  );
  return { onDone };
}

describe('BackupAuthenticatorOffer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  it('explains why, for each case', () => {
    renderOffer(undefined, 'noPasskeyHere');
    expect(screen.getByText('mfa.backupOfferNoPasskey')).toBeTruthy();
  });

  it('adds an authenticator app with the add-factor proof', async () => {
    mockStart.mockResolvedValueOnce(setup);
    mockConfirm.mockResolvedValueOnce({ otherSessionsRevoked: 0 });
    const { onDone } = renderOffer();

    fireEvent.press(screen.getByTestId('mfa-backup-accept'));
    fireEvent.changeText(await screen.findByTestId('mfa-enroll-input'), '123456');
    fireEvent.press(screen.getByTestId('mfa-enroll-submit'));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(mockStart).toHaveBeenCalledWith('proof');
    expect(mockConfirm).toHaveBeenCalledWith('totp-2', '123456');
  });

  it('keeps the setup open after a wrong first code', async () => {
    mockStart.mockResolvedValueOnce(setup);
    mockConfirm.mockRejectedValueOnce(
      new AuthError('That code is incorrect', { code: 'INVALID_MFA_CODE', status: 400 })
    );
    const { onDone } = renderOffer();

    fireEvent.press(screen.getByTestId('mfa-backup-accept'));
    fireEvent.changeText(await screen.findByTestId('mfa-enroll-input'), '123456');
    fireEvent.press(screen.getByTestId('mfa-enroll-submit'));

    expect(await screen.findByText('mfa.wrongCode')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('finishes the sign-in when the person says not now', () => {
    const { onDone } = renderOffer();

    fireEvent.press(screen.getByTestId('mfa-backup-later'));

    expect(onDone).toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      'mfa.backupOfferLaterTitle',
      'mfa.backupOfferLaterMessage'
    );
    expect(mockStart).not.toHaveBeenCalled();
  });

  it('points to the settings when the proof has run out', () => {
    const { onDone } = renderOffer(Date.now() - 1);

    fireEvent.press(screen.getByTestId('mfa-backup-accept'));

    expect(mockStart).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalled();
  });

  it('points to the settings when the backend refuses the proof', async () => {
    mockStart.mockRejectedValueOnce(
      new AuthError('Confirm it is you', { code: 'REAUTH_REQUIRED', status: 403 })
    );
    const { onDone } = renderOffer();

    fireEvent.press(screen.getByTestId('mfa-backup-accept'));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(Alert.alert).toHaveBeenCalledWith(
      'mfa.backupOfferLaterTitle',
      'mfa.backupOfferLaterMessage'
    );
  });
});
