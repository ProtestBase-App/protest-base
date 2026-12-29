#!/usr/bin/env node

const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const REPO_URL = 'https://github.com/ProtestBase-App/protest-base';
const PACKAGE_NAME = 'be.protestbase.app';
const CERTIFICATE =
  'D2:8C:0E:FE:45:53:9A:0E:22:E6:1D:39:2F:2E:21:7A:4E:2C:CB:82:EA:1E:52:47:B2:64:D4:8F:32:EA:48:1A';
const PROTECTION_MARKERS = ['com.pairip', 'com/pairip', 'libpairipcore'];

function run(command, args, { input, encoding = 'utf8', okStatuses = [0] } = {}) {
  const result = spawnSync(command, args, { input, encoding, maxBuffer: 512 * 1024 * 1024 });
  if (result.error) throw new Error(`${command} did not run: ${result.error.message}`);
  if (!okStatuses.includes(result.status)) {
    throw new Error(`${command} ${args[0]} failed:\n${String(result.stderr || result.stdout)}`);
  }
  return result.stdout;
}

function findBuildTools() {
  const sdks = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(os.homedir(), 'Library/Android/sdk'),
    path.join(os.homedir(), 'Android/Sdk'),
  ].filter(Boolean);
  for (const sdk of sdks) {
    const root = path.join(sdk, 'build-tools');
    const versions = fs.existsSync(root) ? fs.readdirSync(root) : [];
    const newest = versions
      .filter((version) =>
        ['apksigner', 'aapt2'].every((tool) => fs.existsSync(path.join(root, version, tool)))
      )
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
    if (newest) return path.join(root, newest);
  }
  throw new Error('No Android SDK build-tools with apksigner and aapt2. Set ANDROID_HOME.');
}

function parseCertificates(output) {
  const digests = output
    .split('\n')
    .filter((line) => !/source stamp/i.test(line))
    .map((line) => line.match(/certificate SHA-256 digest: ([0-9a-f]{64})\b/i)?.[1])
    .filter(Boolean)
    .map((hex) => hex.toUpperCase().match(/../g).join(':'));
  return [...new Set(digests)];
}

function parseBadging(output) {
  const field = (name) => output.match(new RegExp(`^package:.* ${name}='([^']*)'`, 'm'))?.[1];
  const abis = output.match(/^native-code: (.*)$/m)?.[1].match(/[^' ]+/g) || [];
  return {
    packageName: field('name'),
    versionName: field('versionName'),
    versionCode: field('versionCode'),
    debuggable: /^application-debuggable/m.test(output),
    abis,
  };
}

function findProtection(parts) {
  return Object.entries(parts)
    .filter(([, content]) => PROTECTION_MARKERS.some((marker) => content.includes(marker)))
    .map(([part]) => part);
}

function findProblems({ fileName, apk, certificates, protectedParts, commit }) {
  const problems = [];
  if (certificates.length !== 1 || certificates[0] !== CERTIFICATE) {
    problems.push(
      `signed with ${certificates.join(' and ') || 'no certificate'}, expected only ${CERTIFICATE}`
    );
  }
  if (apk.packageName !== PACKAGE_NAME) {
    problems.push(`the package is ${apk.packageName}, expected ${PACKAGE_NAME}`);
  }
  if (apk.debuggable) problems.push('it is a debuggable build');
  if (protectedParts.length > 0) {
    problems.push(
      `Google Play's automatic protection is still in it (${protectedParts.join(', ')}), so it won't open outside Google Play. Turn the protection off in Play Console and upload a new version`
    );
  }
  if (apk.versionName !== commit.version) {
    problems.push(`the APK is ${apk.versionName}, but the commit is ${commit.version}`);
  }
  if (!commit.onMain) {
    problems.push('the commit is not on origin/main. If it was just merged, run git fetch first');
  }
  if (commit.ignoredFiles.length > 0) {
    problems.push(
      `the commit holds private files that GitHub would add to the source zip: ${commit.ignoredFiles.join(', ')}`
    );
  }
  if (fileName !== `protestbase-${apk.versionName}.apk`) {
    problems.push(`name the file protestbase-${apk.versionName}.apk, people download it that way`);
  }
  return problems;
}

function readApk(file) {
  const tools = findBuildTools();
  const aapt2 = path.join(tools, 'aapt2');
  const dump = (...args) => run(aapt2, ['dump', ...args, file]);
  return {
    apk: parseBadging(dump('badging')),
    certificates: parseCertificates(
      run(path.join(tools, 'apksigner'), ['verify', '--print-certs', file])
    ),
    protectedParts: findProtection({
      manifest: dump('xmltree', '--file', 'AndroidManifest.xml'),
      files: run('unzip', ['-Z1', file]),
      code: run('unzip', ['-p', file, 'classes*.dex'], { encoding: 'buffer' }),
    }),
  };
}

function readCommit(ref) {
  const sha = run('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
    okStatuses: [0, 1],
  }).trim();
  if (!sha) throw new Error(`there is no commit ${ref} in this clone. Run git fetch and try again`);
  const isAncestor = spawnSync('git', ['merge-base', '--is-ancestor', sha, 'origin/main']);
  const ignored = run('git', ['check-ignore', '--no-index', '--stdin', '-z'], {
    input: run('git', ['ls-tree', '-r', '-z', '--name-only', sha]),
    okStatuses: [0, 1],
  });
  return {
    sha,
    version: JSON.parse(run('git', ['show', `${sha}:package.json`])).version,
    onMain: isAncestor.status === 0,
    ignoredFiles: ignored.split('\0').filter(Boolean),
  };
}

function releaseNotes({ apk, fileName, sha256 }) {
  return `## What's new

<!-- Write what changed here, in a few short lines. -->

## Install or update

- **With [Obtainium](https://github.com/ImranR98/Obtainium):** add \`${REPO_URL}\`. It tells you when there is a new version.
- **By hand:** download \`${fileName}\` below. You then have to check for new versions yourself.

This is the same app as on Google Play, signed with the same key. Install it over the version you have. If you uninstall that version first, you lose your saved events.

## Verify

| | |
| --- | --- |
| Package | \`${apk.packageName}\` |
| Version | ${apk.versionName} (${apk.versionCode}) |
| SHA-256 of the APK | \`${sha256}\` |
| SHA-256 of the signing certificate | \`${CERTIFICATE}\` |

The certificate is also published on [protestbase.be](https://protestbase.be/.well-known/assetlinks.json).
`;
}

function writeNotes(file, notes, sha256) {
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, notes);
  } else if (!fs.readFileSync(file, 'utf8').includes(sha256)) {
    throw new Error(`${file} belongs to another APK. Move it away and run this again.`);
  }
}

function main([apkPath, ref]) {
  if (!apkPath || !ref) {
    console.error('Usage: npm run check:release-apk -- <file.apk> <commit EAS built>');
    process.exit(1);
  }
  const file = path.resolve(apkPath);
  const fileName = path.basename(file);
  const bytes = fs.readFileSync(file);
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  const commit = readCommit(ref);
  const { apk, certificates, protectedParts } = readApk(file);

  const problems = findProblems({ fileName, apk, certificates, protectedParts, commit });
  if (problems.length > 0) {
    console.error(`FAIL: do not publish ${fileName}:`);
    problems.forEach((problem) => console.error(`  - ${problem}`));
    process.exit(1);
  }

  const version = apk.versionName;
  const notesFile = `local/builds/release-notes-${version}.md`;
  writeNotes(notesFile, releaseNotes({ apk, fileName, sha256 }), sha256);

  console.log(`OK: ProtestBase ${version} (${apk.versionCode}) can be published.`);
  console.log(`  Size: ${(bytes.length / 1e6).toFixed(1)} MB (${apk.abis.join(', ')})`);
  console.log(`  SHA-256: ${sha256}`);
  console.log(`  Commit: ${commit.sha}`);
  console.log(`
Next:
1. Install it on a phone without Google Play. The app must open.
2. Write what changed in ${notesFile}
3. Create the draft and check it on GitHub:
   gh release create ${version} "${file}" --draft --prerelease --target ${commit.sha} --title "ProtestBase ${version}" --notes-file ${notesFile}
4. Publish it as a pre-release and test the update with Obtainium (pre-releases turned on):
   gh release edit ${version} --draft=false
5. Offer it to everyone:
   gh release edit ${version} --prerelease=false --latest`);
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exit(1);
  }
}

module.exports = { CERTIFICATE, findProblems, findProtection, parseBadging, parseCertificates };
