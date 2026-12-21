import { readFile, writeFile } from 'node:fs/promises';

// Explicit refresh: builds and documentation visitors never depend on GitHub API availability.
// `--check` is the CI gate: it fails when a published release is missing from the snapshot.
const repository = 'RemakeLive/TikTools-app';
const source = `https://api.github.com/repos/${repository}/releases?per_page=5`;
const prefix = `https://github.com/${repository}/releases/`;
const snapshotUrl = new URL('../../docs/experience/releases.json', import.meta.url);

export interface Release { tag_name: string; name: string; html_url: string; published_at: string | null; draft: boolean; prerelease: boolean; body: string | null; assets: Array<{ name: string; size: number; browser_download_url: string; state: string }> }
export interface Snapshot { releases: Array<{ tag: string; publishedAt: string }> }
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

function headers(token = process.env.GITHUB_TOKEN): Record<string, string> {
  return token
    ? { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` }
    : { Accept: 'application/vnd.github+json' };
}

export async function fetchPublishedReleases(request: Fetch = fetch): Promise<Release[]> {
  const published: Release[] = [];
  for (let page = 1; published.length < 5; page++) {
    const response = await request(`${source}&page=${page}`, { headers: headers() });
    if (!response.ok) throw new Error(`GitHub releases: ${response.status}`);
    const entries: Release[] = await response.json();
    published.push(...entries.filter(entry =>
      /^v\d+\.\d+\.\d+/.test(entry.tag_name) && !entry.draft && entry.published_at && entry.html_url.startsWith(prefix)));
    if (entries.length < 5 || !response.headers.get('link')?.includes('rel="next"')) break;
  }
  return published.slice(0, 5);
}

/** Newest published release absent from the snapshot, or undefined when the snapshot is current. */
export function staleRelease(snapshot: Snapshot, published: Release[]): Release | undefined {
  const newest = published.toSorted((a, b) => Date.parse(b.published_at ?? '') - Date.parse(a.published_at ?? ''))[0];
  if (!newest) throw new Error('GitHub returned no published releases; cannot verify the snapshot.');
  return snapshot.releases.some(release => release.tag === newest.tag_name) ? undefined : newest;
}

export async function checkSnapshot(request: Fetch = fetch): Promise<string> {
  const snapshot: Snapshot = JSON.parse(await readFile(snapshotUrl, 'utf8'));
  const missing = staleRelease(snapshot, await fetchPublishedReleases(request));
  if (missing) {
    throw new Error(`docs/experience/releases.json lacks ${missing.tag_name}, published ${missing.published_at}. Run: bun scripts/release/refresh-docs-releases.ts`);
  }
  return `Release snapshot is current (newest: ${snapshot.releases[0]?.tag}).`;
}

async function refresh(): Promise<string> {
  const entries = await fetchPublishedReleases();
  const releases = await Promise.all(entries.map(async (entry) => {
    const prose = (entry.body ?? '').replace(/\r/g, '');
    const bullets: string[] = [];
    let continuing = false;
    for (const line of prose.split('\n')) {
      if (/^[-*] /.test(line)) { bullets.push(line.slice(2)); continuing = true; }
      else if (continuing && line.trim() && !/^\s*(#|```)/.test(line)) bullets[bullets.length - 1] += ` ${line.trim()}`;
      else continuing = false;
    }
    const highlights = bullets.slice(0, 3).map((line) => line.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/\s+by @\S+\s*(?:in)?\s*$/, '').replace(/[*`]/g, '').trim());
    // Some releases publish only a comparison link. Use its actual commit titles,
    // rather than guessing release features from the application version.
    const comparison = prose.match(/https:\/\/github\.com\/(?:RemakeLive|memelser|nglmercer)\/TikTools-app\/compare\/([\w.~-]+\.\.\.[\w.~-]+)/)?.[1];
    if (!highlights.length && comparison) {
      const changes = await fetch(`https://api.github.com/repos/${repository}/compare/${comparison}`, { headers: headers() });
      if (!changes.ok) throw new Error(`GitHub comparison: ${changes.status}`);
      const data = await changes.json() as { commits: Array<{ commit: { message: string } }> };
      highlights.push(...data.commits.slice(-3).map((commit) => commit.commit.message.split('\n')[0]!));
    }
    return {
      tag: entry.tag_name, name: entry.name || entry.tag_name, url: entry.html_url,
      publishedAt: entry.published_at, prerelease: entry.prerelease,
      highlights,
      assets: entry.assets.filter((asset) => asset.state === 'uploaded' && asset.browser_download_url.startsWith(`${prefix}download/`)).map((asset) => ({ name: asset.name, size: asset.size, url: asset.browser_download_url })),
    };
  }));
  if (!releases.length) throw new Error('GitHub returned no published releases; retaining the existing snapshot.');
  await writeFile(snapshotUrl, JSON.stringify({ source, checkedAt: new Date().toISOString(), releases }, null, 2) + '\n');
  return `Updated documentation snapshot: ${releases.length} published releases.`;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--check')) {
    throw new Error('usage: bun scripts/release/refresh-docs-releases.ts [--check]');
  }
  console.log(args[0] === '--check' ? await checkSnapshot() : await refresh());
}
