import {
  CERTIFICATE,
  findProblems,
  findProtection,
  parseBadging,
  parseCertificates,
} from '@/scripts/check-release-apk';

const digestLine = (signer: string, certificate: string) =>
  `${signer}: certificate SHA-256 digest: ${certificate.replace(/:/g, '').toLowerCase()}`;
const OTHER_CERTIFICATE = Array(32).fill('AB').join(':');

const BADGING = `package: name='be.protestbase.app' versionCode='91' versionName='3.5.2' platformBuildVersionName='17' platformBuildVersionCode='37'
minSdkVersion:'24'
application: label='ProtestBase' icon='res/icon.png'
native-code: 'arm64-v8a' 'x86_64'`;

const goodRelease = () => ({
  fileName: 'protestbase-3.5.2.apk',
  apk: parseBadging(BADGING),
  certificates: [CERTIFICATE],
  protectedParts: [] as string[],
  commit: { version: '3.5.2', onMain: true, ignoredFiles: [] as string[] },
});

describe('parseCertificates', () => {
  it('lists each signing certificate once and ignores the source stamp of Google Play', () => {
    const output = [
      digestLine('V2 Signer', CERTIFICATE),
      digestLine('V3 Signer', CERTIFICATE),
      digestLine('Source Stamp Signer', OTHER_CERTIFICATE),
    ].join('\n');
    expect(parseCertificates(output)).toEqual([CERTIFICATE]);
  });

  it('keeps every different signing certificate', () => {
    const output = [
      digestLine('Signer #1', CERTIFICATE),
      digestLine('Signer #2', OTHER_CERTIFICATE),
    ].join('\n');
    expect(parseCertificates(output)).toEqual([CERTIFICATE, OTHER_CERTIFICATE]);
  });
});

describe('parseBadging', () => {
  it('reads the package, version and processor types', () => {
    expect(parseBadging(BADGING)).toEqual({
      packageName: 'be.protestbase.app',
      versionName: '3.5.2',
      versionCode: '91',
      debuggable: false,
      abis: ['arm64-v8a', 'x86_64'],
    });
  });

  it('recognises a debuggable build', () => {
    expect(parseBadging(`${BADGING}\napplication-debuggable`).debuggable).toBe(true);
  });
});

describe('findProtection', () => {
  it('names the parts that hold Google Play protection code', () => {
    expect(
      findProtection({
        manifest: 'com.pairip.licensecheck.LicenseActivity',
        files: 'classes.dex\nlib/arm64-v8a/libhermes.so',
        code: Buffer.from('Lcom/pairip/licensecheck/LicenseClient;'),
      })
    ).toEqual(['manifest', 'code']);
  });
});

describe('findProblems', () => {
  it('accepts the APK Google signed from a commit on main', () => {
    expect(findProblems(goodRelease())).toEqual([]);
  });

  it.each([
    ['another certificate', { certificates: [OTHER_CERTIFICATE] }, 'signed with AB'],
    ['a second certificate', { certificates: [CERTIFICATE, OTHER_CERTIFICATE] }, 'signed with D2'],
    ['no certificate', { certificates: [] }, 'signed with no certificate'],
    ['protection code', { protectedParts: ['manifest'] }, 'automatic protection'],
    ['another file name', { fileName: '91.apk' }, 'name the file protestbase-3.5.2.apk'],
  ])('refuses %s', (_, change, problem) => {
    expect(findProblems({ ...goodRelease(), ...change })).toEqual([
      expect.stringContaining(problem),
    ]);
  });

  it.each([
    ['another package', { packageName: 'be.protestbase.app.preview' }, 'the package is'],
    ['a debuggable build', { debuggable: true }, 'debuggable'],
  ])('refuses %s', (_, change, problem) => {
    const release = goodRelease();
    expect(findProblems({ ...release, apk: { ...release.apk, ...change } })).toEqual([
      expect.stringContaining(problem),
    ]);
  });

  it.each([
    ['another version', { version: '3.5.1' }, 'the commit is 3.5.1'],
    ['a commit outside main', { onMain: false }, 'not on origin/main'],
    ['a commit with a private file', { ignoredFiles: ['notes.md'] }, 'notes.md'],
  ])('refuses %s', (_, change, problem) => {
    const release = goodRelease();
    expect(findProblems({ ...release, commit: { ...release.commit, ...change } })).toEqual([
      expect.stringContaining(problem),
    ]);
  });
});
