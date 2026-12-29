import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { webBackendOrigin } from '../origins.ts';
import { parseHostedPlan, parseVerificationWindow, validVerificationCode, type DeletionProof, type HostedPlan } from './plan.ts';

export class WebBackendError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = 'WebBackendError';
  }
}

export interface WebSession {
  readonly token: string;
  readonly owner: string;
  readonly expiresAt: number;
}

export interface GoogleChallenge {
  clientId: string;
  nonce: string;
}

export interface DesktopGrant { code: string; email: string }

export class GoogleLink<T = WebSession & { email: string }> {
  constructor(
    readonly email: string,
    readonly confirm: (password: string) => Promise<T>,
  ) {}
}

export interface CloudRecord {
  readonly id: string;
  readonly revision: number;
  readonly document: Record<string, unknown>;
}

export interface OverlayToken {
  readonly id: string;
  readonly overlayId: string;
  readonly token: string;
}

const DOCUMENT_ID = /^[a-z][a-z0-9-]{0,63}$/;

function jsonHeaders(token?: string): HeadersInit {
  return {
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    const payload: unknown = JSON.parse(text);
    return payload;
  } catch {
    throw new WebBackendError(response.status, 'RemakeBackend returned a non-JSON response.');
  }
}

export class WebBackendClient {
  readonly origin: string;
  #token: string | undefined;

  constructor(origin = webBackendOrigin(), private readonly expired?: () => void) {
    this.origin = origin;
  }

  get sessionToken(): string | undefined {
    return this.#token;
  }

  setSession(token: string | undefined): void {
    this.#token = token;
  }

  async #request(path: string, init: RequestInit, expected: number, onConflict?: (body: unknown) => GoogleLink<unknown>): Promise<unknown> {
    const token = this.#token;
    const ensureCurrent = () => {
      // Logout can finish after the local account has already been cleared.
      if (token !== this.#token && !(path === '/v1/session' && init.method === 'DELETE')) {
        throw new WebBackendError(0, 'The account session changed.');
      }
    };
    let response: Response;
    try {
      response = await fetch(`${this.origin}${path}`, {
        ...init,
        signal: init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000),
        redirect: 'error',
        credentials: 'omit',
        headers: { ...jsonHeaders(this.#token), ...init.headers },
      });
    } catch {
      throw new WebBackendError(0, 'RemakeBackend could not be reached.');
    }
    ensureCurrent();
    if (response.status === 401 && token && token === this.#token && path !== '/v1/session') this.expired?.();
    if (response.status === 409 && onConflict) {
      const value = await readJson(response);
      ensureCurrent();
      return onConflict(value);
    }
    if (response.status !== expected) {
      throw new WebBackendError(response.status, `RemakeBackend returned HTTP ${response.status}.`);
    }
    if (expected === 204) return null;
    const value = await readJson(response);
    ensureCurrent();
    return value;
  }

  async login(email: string, password: string, mode: 'login' | 'register' = 'login'): Promise<WebSession> {
    const payload = await this.#request(mode === 'register' ? '/v1/register' : '/v1/session', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }, 200);
    return this.#acceptSession(payload);
  }

  async authProviders(signal: AbortSignal) {
    const data = await this.#request('/v1/auth/providers', { method: 'GET', signal }, 200);
    return {
      google: isPlainRecord(data) && data.google === true,
      reset: isPlainRecord(data) && data.password_reset === true,
    };
  }

  async requestPasswordReset(email: string) {
    await this.#request('/v1/password/reset/request', {
      method: 'POST', body: JSON.stringify({ email }),
    }, 202);
  }

  async resetPassword(email: string, code: string, newPassword: string) {
    await this.#request('/v1/password/reset/confirm', {
      method: 'POST', body: JSON.stringify({ email, code, new_password: newPassword }),
    }, 204);
  }

  async changePassword(currentPassword: string, newPassword: string) {
    await this.#request('/v1/account/password', {
      method: 'POST', body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    }, 204);
  }

  async googleChallenge(signal: AbortSignal): Promise<GoogleChallenge> {
    return this.#googleChallenge('/v1/google/challenge', signal);
  }

  async deleteChallenge(signal: AbortSignal) {
    return this.#googleChallenge('/v1/account/delete/challenge', signal);
  }

  async deleteAccount(proof: DeletionProof) {
    await this.#request('/v1/account/delete', {
      method: 'POST', body: JSON.stringify({ ...proof, confirm: 'DELETE' }),
    }, 204);
  }

  async #googleChallenge(path: string, signal: AbortSignal): Promise<GoogleChallenge> {
    const data = await this.#request(path, { method: 'POST', body: '{}', signal }, 200);
    if (!isPlainRecord(data) || typeof data.client_id !== 'string' || typeof data.nonce !== 'string'
      || !/^[a-zA-Z0-9-]{1,180}\.apps\.googleusercontent\.com$/.test(data.client_id)
      || !/^[0-9a-f]{64}$/.test(data.nonce)) {
      throw new WebBackendError(200, 'Invalid Google challenge.');
    }
    return { clientId: data.client_id, nonce: data.nonce };
  }

  async googleSession(credential: string, nonce: string) {
    return this.#googleExchange({ credential, nonce }, data => this.#verifiedSession(data));
  }

  async googleDesktop(credential: string, nonce: string, challenge: string) {
    return this.#googleExchange({ credential, nonce, desktop_challenge: challenge }, (data): DesktopGrant => {
      if (!isPlainRecord(data) || typeof data.email !== 'string' || !data.email.trim()
        || typeof data.code !== 'string' || !/^[a-f0-9]{32}$/.test(data.code) || 'token' in data) {
        throw new WebBackendError(200, 'Invalid desktop grant.');
      }
      return { email: data.email, code: data.code };
    });
  }

  async #googleExchange<T>(
    body: { credential: string; nonce: string; desktop_challenge?: string },
    accept: (data: unknown) => T,
  ): Promise<T | GoogleLink<T>> {
    const data = await this.#request('/v1/google/session', {
      method: 'POST', body: JSON.stringify(body),
    }, 200, payload => {
      if (!isPlainRecord(payload) || typeof payload.email !== 'string' || !payload.email.trim()
        || typeof payload.link_token !== 'string' || !/^[0-9a-f]{64}$/.test(payload.link_token)) {
        throw new WebBackendError(409, 'Google sign-in conflict.');
      }
      // Keep the short-lived ticket out of the UI, storage and URL.
      const ticket = payload.link_token;
      return new GoogleLink<T>(payload.email, async password => accept(await this.#request('/v1/google/link', {
        method: 'POST', body: JSON.stringify({ link_token: ticket, password }),
      }, 200)));
    });
    if (data instanceof GoogleLink) return data;
    return accept(data);
  }

  #verifiedSession(data: unknown) {
    if (!isPlainRecord(data) || typeof data.email !== 'string' || !data.email.trim()) {
      throw new WebBackendError(200, 'Missing verified account.');
    }
    return { ...this.#acceptSession(data), email: data.email };
  }

  #acceptSession(payload: unknown): WebSession {
    if (!isPlainRecord(payload) || typeof payload.token !== 'string' || typeof payload.owner !== 'string'
      || typeof payload.expires_at !== 'number') {
      throw new WebBackendError(200, 'RemakeBackend returned an invalid session.');
    }
    this.#token = payload.token;
    return { token: payload.token, owner: payload.owner, expiresAt: payload.expires_at };
  }

  async logout(): Promise<void> {
    const token = this.#token;
    if (!token) return;
    try {
      await this.#request('/v1/session', { method: 'DELETE', keepalive: true, signal: AbortSignal.timeout(10_000) }, 204);
    } finally {
      if (token === this.#token) this.#token = undefined;
    }
  }

  async getPlan(signal: AbortSignal): Promise<HostedPlan | undefined> {
    if (!this.#token) throw new WebBackendError(401, 'Sign in first');
    try {
      const payload = await this.#request('/v1/plan', { method: 'GET', signal, cache: 'no-store' }, 200);
      const plan = parseHostedPlan(payload);
      if (!plan) throw new WebBackendError(200, 'RemakeBackend returned an invalid plan.');
      return plan;
    } catch (error) {
      // Older hosted deployments have no plan endpoint. Do not assume Free.
      if (error instanceof WebBackendError && error.status === 404) return;
      throw error;
    }
  }

  async requestEmailVerification(signal: AbortSignal) {
    if (!this.#token) throw new WebBackendError(401, 'Sign in first');
    const data = await this.#request('/v1/email/verification/request', {
      method: 'POST', signal, cache: 'no-store', body: '{}',
    }, 200);
    const timing = parseVerificationWindow(data);
    if (!timing) throw new WebBackendError(200, 'Invalid verification window.');
    return timing;
  }

  async confirmEmailVerification(code: string, signal: AbortSignal): Promise<void> {
    if (!this.#token) throw new WebBackendError(401, 'Sign in first');
    if (!validVerificationCode(code)) throw new WebBackendError(400, 'Invalid verification code.');
    const data = await this.#request('/v1/email/verification/confirm', {
      method: 'POST', signal, cache: 'no-store', body: JSON.stringify({ code }),
    }, 200);
    if (!isPlainRecord(data) || data.verified !== true) {
      throw new WebBackendError(200, 'Invalid verification result.');
    }
  }

  async kickFeed(signal: AbortSignal): Promise<unknown> {
    if (!this.#token) throw new WebBackendError(401, 'Sign in first');
    return this.#request('/v1/live/kick/feed', { method: 'GET', cache: 'no-store', signal }, 200);
  }

  async kickAuthorization(method: 'GET' | 'POST' | 'DELETE', signal: AbortSignal): Promise<unknown> {
    if (!this.#token) throw new WebBackendError(401, 'Sign in first');
    return this.#request('/v1/live/kick/authorize', {
      method, signal, cache: 'no-store', body: method === 'POST' ? '{}' : undefined,
    }, method === 'DELETE' ? 204 : 200);
  }

  async finishKick(code: string, state: string, signal: AbortSignal): Promise<unknown> {
    if (!this.#token) throw new WebBackendError(401, 'Sign in first');
    return this.#request('/v1/live/kick/finish', {
      method: 'POST', signal, cache: 'no-store', body: JSON.stringify({ code, state }),
    }, 200);
  }

  async searchLiveChannels(keyword: string, offset: number, signal: AbortSignal): Promise<unknown> {
    if (!this.#token) throw new WebBackendError(401, 'Sign in first');
    return this.#request('/v1/live/tiktok/search', {
      method: 'POST', cache: 'no-store',
      signal,
      body: JSON.stringify({ keyword, offset }),
    }, 200);
  }

  async listDocuments(): Promise<CloudRecord[]> {
    const payload = await this.#request('/v1/documents', { method: 'GET' }, 200);
    if (!Array.isArray(payload)) throw new WebBackendError(200, 'RemakeBackend returned an invalid document list.');
    return payload.map(value => parseRecord(value));
  }

  async getDocument(id: string): Promise<CloudRecord> {
    if (!DOCUMENT_ID.test(id)) throw new WebBackendError(400, 'Invalid document ID.');
    return parseRecord(await this.#request(`/v1/documents/${id}`, { method: 'GET' }, 200), id);
  }

  async putDocument(id: string, expectedRevision: number, document: Record<string, unknown>): Promise<CloudRecord> {
    if (!DOCUMENT_ID.test(id)) throw new WebBackendError(400, 'Invalid document ID.');
    return parseRecord(await this.#request(`/v1/documents/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ expected_revision: expectedRevision, document }),
    }, 200), id);
  }

  async issueOverlayToken(overlayId: string): Promise<OverlayToken> {
    if (!DOCUMENT_ID.test(overlayId)) throw new WebBackendError(400, 'Invalid overlay ID.');
    const raw = await this.#request(`/v1/overlays/${overlayId}/tokens`, { method: 'POST', body: '{}' }, 200);
    return parseOverlayToken(raw, overlayId);
  }

  async activeOverlayToken(overlayId: string, saved: unknown): Promise<OverlayToken | undefined> {
    if (!DOCUMENT_ID.test(overlayId) || !isPlainRecord(saved)) return;
    let candidate: OverlayToken;
    try {
      candidate = parseOverlayToken({ ...saved, overlay_id: saved.overlayId }, overlayId);
    } catch {
      // Malformed tab data cannot authorize output or trigger automatic issuance.
      return;
    }
    const list = await this.#request(`/v1/overlays/${overlayId}/tokens`, { method: 'GET' }, 200);
    if (Array.isArray(list) && list.some(entry => isPlainRecord(entry) && entry.overlay_id === overlayId
      && entry.id === candidate.id && entry.revoked === false && entry.scene === '')) return candidate;
  }

  async rotateOverlayToken(current: OverlayToken): Promise<OverlayToken> {
    const path = `/v1/overlays/${current.overlayId}/tokens/${current.id}/rotate`;
    return parseOverlayToken(await this.#request(path, { method: 'POST' }, 200), current.overlayId);
  }

  async revokeOverlayToken(current: OverlayToken): Promise<void> {
    await this.#request(`/v1/overlays/${current.overlayId}/tokens/${current.id}`, { method: 'DELETE' }, 204);
  }

  async publishOverlaySignal(overlayId: string, signal: { kind: 'test' | 'alert'; text: string; signal?: string }, abort?: AbortSignal): Promise<void> {
    await this.#request(`/v1/overlays/${overlayId}/events`, {
      method: 'POST',
      body: JSON.stringify(signal), signal: abort,
    }, 204);
  }

  async listWebPlugins(): Promise<Array<{ id: string; targets?: string[] }>> {
    try {
      const payload = await this.#request('/v1/catalog', { method: 'GET' }, 200);
      if (!Array.isArray(payload)) return [];
      return payload.flatMap((item) => {
        if (!isPlainRecord(item) || !isPlainRecord(item.review) || !isPlainRecord(item.review.release)
          || typeof item.review.release.plugin !== 'string') return [];
        const targets = Array.isArray(item.targets)
          ? item.targets.filter((target): target is string => typeof target === 'string')
          : undefined;
        return [{ id: item.review.release.plugin, targets }];
      });
    } catch (error) {
      if (error instanceof WebBackendError && (error.status === 404 || error.status === 0)) return [];
      throw error;
    }
  }
}

export function parseRecord(value: unknown, expectedId?: string): CloudRecord {
  if (!isPlainRecord(value) || typeof value.id !== 'string' || typeof value.revision !== 'number'
    || (expectedId !== undefined && expectedId !== value.id) || !Number.isSafeInteger(value.revision)
    || value.revision < 1 || !isPlainRecord(value.document)) {
    throw new WebBackendError(200, 'RemakeBackend returned an invalid document.');
  }
  return { id: value.id, revision: value.revision, document: value.document };
}

function parseOverlayToken(value: unknown, overlayId: string): OverlayToken {
  if (!isPlainRecord(value) || value.overlay_id !== overlayId || typeof value.id !== 'string'
    || !/^[0-9a-f]{64}$/.test(value.id) || typeof value.token !== 'string' || !/^[0-9a-f]{64}$/.test(value.token)) {
    throw new WebBackendError(200, 'RemakeBackend returned an invalid overlay token.');
  }
  return { id: value.id, overlayId, token: value.token };
}

export function overlayPlayerUrl(token: string, relay: string, base = document.baseURI, locale?: string): string {
  const url = new URL('overlay.html', base);
  url.hash = new URLSearchParams({ token, relay, ...(locale ? { locale } : {}) }).toString();
  return url.href;
}
