/** Prepare a version branch, or tag the reviewed release on the official remake branch. */
import { resolve } from 'node:path';
import { parseGitHubRepository } from '../lib/git-tools.ts';

const repositoryRoot = resolve(import.meta.dir, '../..');

const BRANCH = 'remake';
const RELEASE_REMOTE = process.env.TIKTOOLS_RELEASE_REMOTE ?? 'origin';

function fail(message: string): never {
  console.error(`release cut failed: ${message}`);
  process.exit(1);
}

async function run(command: string[], options: { capture?: boolean } = {}): Promise<string> {
  const process = Bun.spawn(command, {
    cwd: repositoryRoot,
    stdout: options.capture ? 'pipe' : 'inherit',
    stderr: options.capture ? 'pipe' : 'inherit',
  });
  const code = await process.exited;
  const out = options.capture ? await new Response(process.stdout).text() : '';
  if (code !== 0) {
    const err = options.capture ? await new Response(process.stderr).text() : '';
    fail(`${command.join(' ')} exited ${code}${err ? `\n${err.slice(-1500)}` : ''}`);
  }
  return out.trim();
}

const version = process.argv.slice(2).find((arg) => !arg.startsWith('-'))?.replace(/^v/, '');
if (!version || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  fail('expected exactly one semver argument, e.g. `bun scripts/task.ts release cut 4.5.3`');
}
const tag = `v${version}`;

/** Repository shipped clients read their update feed and assets from. */
const CANONICAL_RELEASE_REPOSITORY = 'RemakeLive/TikTools-app';

function parseRemoteRepo(remote: string, url: string): string {
  return parseGitHubRepository(url) ?? fail(`cannot parse owner/repo from ${remote} url`);
}

async function resolvedRemoteRepo(remote: string): Promise<string> {
  const intended = parseRemoteRepo(remote, await run(['git', 'remote', 'get-url', remote], { capture: true }));
  // Validate every destination, including a separately configured push URL.
  const pushUrls = (await run(['git', 'remote', 'get-url', '--push', '--all', remote], { capture: true }))
    .split('\n').map((url) => url.trim()).filter(Boolean);
  for (const pushUrl of pushUrls) {
    const pushRepo = parseRemoteRepo(remote, pushUrl);
    if (pushRepo.toLowerCase() !== intended.toLowerCase()) {
      fail(`${remote} push URL resolves to ${pushRepo}, expected ${intended}; fix the remote pushurl or set TIKTOOLS_${remote.toUpperCase()}_REPO explicitly`);
    }
  }
  return intended;
}

// A halfway release commit is worse than none: require a clean tree up front.
if ((await run(['git', 'status', '--porcelain'], { capture: true })) !== '') {
  fail('working tree is not clean; commit or stash everything first');
}
const branch = await run(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], { capture: true });
if (branch !== BRANCH) fail(`expected to be on ${BRANCH}, not ${branch}`);
if (await run(['git', 'tag', '--list', tag], { capture: true })) fail(`tag ${tag} already exists locally`);

// Check the official repository before creating a branch or a tag.
const releaseRepository = await resolvedRemoteRepo(RELEASE_REMOTE);
if (releaseRepository.toLowerCase() !== CANONICAL_RELEASE_REPOSITORY.toLowerCase()) {
  fail(`${RELEASE_REMOTE} resolves to ${releaseRepository}, expected ${CANONICAL_RELEASE_REPOSITORY}; fix the remote`);
}
const head = await run(['git', 'rev-parse', 'HEAD'], { capture: true });
const remoteSha = await run(['git', 'ls-remote', RELEASE_REMOTE, 'refs/heads/' + BRANCH], { capture: true });
if (remoteSha.split(/\s/)[0] !== head) {
  fail('Update the local remake branch to the reviewed remote commit before cutting a release.');
}
if (await run(['git', 'ls-remote', RELEASE_REMOTE, 'refs/tags/' + tag], { capture: true })) {
  fail('The release tag already exists in the official repository.');
}

const current = await Bun.file(resolve(repositoryRoot, 'package.json')).json();
if (current.version !== version) {
  // Branch protection requires CI on the exact version changes before tagging.
  const branch = 'release/' + tag;
  await run(['git', 'switch', '-c', branch]);
  await run(['bun', 'scripts/release/bump-version.ts', version]);
  await run(['bun', 'scripts/build/regenerate-control.ts']);
  await run(['bun', 'scripts/release/check-version.ts']);
  await run(['git', 'add', 'Cargo.toml', 'Cargo.lock', 'Packager.toml', 'package.json', 'crates', 'providers', 'contracts']);
  await run(['git', 'commit', '-m', 'chore: prepare ' + tag]);
  await run(['git', 'push', '-u', RELEASE_REMOTE, 'HEAD:refs/heads/' + branch]);
  console.log('Open a release PR at https://github.com/' + releaseRepository + '/compare/remake...' + branch);
  console.log('After merging, update remake and repeat the release cut command to publish ' + tag);
} else {
  process.env.RELEASE_TAG = tag;
  await run(['bun', 'scripts/release/check-version.ts']);
  await run(['git', 'tag', '-a', tag, head, '-m', 'Release ' + tag]);
  await run(['git', 'push', RELEASE_REMOTE, 'refs/tags/' + tag]);
  await run(['bun', 'scripts/release/release-watch.ts', '--ref', tag]);
}
