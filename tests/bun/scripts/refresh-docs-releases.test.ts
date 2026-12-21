import { describe, expect, test } from 'bun:test';
import { fetchPublishedReleases, staleRelease, type Release, type Snapshot } from '../../../scripts/release/refresh-docs-releases.ts';

const releasePage = 'https://github.com/RemakeLive/TikTools-app/releases/tag/';

function release(tag: string, publishedAt: string | null, draft = false): Release {
  return {
    tag_name: tag,
    name: tag,
    html_url: `${releasePage}${tag}`,
    published_at: publishedAt,
    draft,
    prerelease: false,
    body: '',
    assets: [],
  };
}

function snapshot(...tags: string[]): Snapshot {
  return { releases: tags.map(tag => ({ tag, publishedAt: '2026-12-01T00:00:00Z' })) };
}

function respondWith(body: unknown, status = 200) {
  return async () => new Response(JSON.stringify(body), { status });
}

describe('staleRelease', () => {
  test('passes when the newest published release is in the snapshot', () => {
    const published = [release('v4.6.0', '2026-11-01T00:00:00Z'), release('v4.7.0', '2026-12-09T00:00:00Z')];
    expect(staleRelease(snapshot('v4.7.0', 'v4.6.0'), published)).toBeUndefined();
  });

  test('reports the newest published release when the snapshot lags it', () => {
    const published = [release('v4.7.0', '2026-12-09T00:00:00Z'), release('v4.8.0', '2026-12-20T00:00:00Z')];
    expect(staleRelease(snapshot('v4.7.0'), published)?.tag_name).toBe('v4.8.0');
  });

  test('fails visibly when GitHub lists no published release', () => {
    expect(() => staleRelease(snapshot('v4.7.0'), [])).toThrow(/no published releases/);
  });
});

describe('fetchPublishedReleases', () => {
  test('ignores drafts, unpublished entries and foreign URLs', async () => {
    const foreign = { ...release('v9.0.0', '2026-12-30T00:00:00Z'), html_url: 'https://example.com/v9.0.0' };
    const entries = [release('v4.7.0', '2026-12-09T00:00:00Z'), release('v4.8.0', null), release('v4.9.0', '2026-12-29T00:00:00Z', true), foreign];
    const published = await fetchPublishedReleases(respondWith(entries));
    expect(published.map(entry => entry.tag_name)).toEqual(['v4.7.0']);
  });

  test('skips a full page of tool releases before collecting desktop versions', async () => {
    const date = '2026-12-09T00:00:00Z';
    const published = await fetchPublishedReleases(async url => {
      const page = new URL(url).searchParams.get('page');
      const tag = page === '1' ? 'tools-v' : 'v';
      const entries = Array.from({ length: 5 }, (_, index) => release(`${tag}1.0.${index}`, date));
      return Response.json(entries, { headers: { link: '<unused>; rel="next"' } });
    });
    expect(published.map(entry => entry.tag_name)).toEqual(['v1.0.0', 'v1.0.1', 'v1.0.2', 'v1.0.3', 'v1.0.4']);
  });

  test('fails instead of passing when the GitHub API is unavailable', async () => {
    await expect(fetchPublishedReleases(respondWith({ message: 'rate limited' }, 403))).rejects.toThrow('GitHub releases: 403');
  });
});
