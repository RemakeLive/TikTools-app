import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { webBackendOrigin } from '../origins.ts';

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

export interface CloudRecord {
  readonly id: string;
  readonly revision: number;
  readonly document: Record<string, unknown>;
}

export interface OverlayToken {
  readonly overlayId: string;
  readonly token: string;
}

export interface OverlaySignalPayload {
  readonly type: 'test' | 'signal' | 'stop';
  readonly name?: string;
  readonly text?: string;
  readonly data?: Record<string, string | number>;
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

  constructor(origin = webBackendOrigin()) {
    this.origin = origin;
  }

  get sessionToken(): string | undefined {
    return this.#token;
  }

  setSession(token: string | undefined): void {
    this.#token = token;
  }

  async #request(path: string, init: RequestInit, expected: number): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(`${this.origin}${path}`, {
        ...init,
        redirect: 'error',
        credentials: 'omit',
        headers: { ...jsonHeaders(this.#token), ...init.headers },
      });
    } catch {
      throw new WebBackendError(0, 'RemakeBackend could not be reached.');
    }
    if (response.status !== expected) {
      throw new WebBackendError(response.status, `RemakeBackend returned HTTP ${response.status}.`);
    }
    if (expected === 204) return null;
    return readJson(response);
  }

  async login(email: string, password: string): Promise<WebSession> {
    const payload = await this.#request('/v1/session', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }, 200);
    if (!isPlainRecord(payload) || typeof payload.token !== 'string' || typeof payload.owner !== 'string'
      || typeof payload.expires_at !== 'number') {
      throw new WebBackendError(200, 'RemakeBackend returned an invalid session.');
    }
    this.#token = payload.token;
    return { token: payload.token, owner: payload.owner, expiresAt: payload.expires_at };
  }

  async logout(): Promise<void> {
    if (!this.#token) return;
    await this.#request('/v1/session', { method: 'DELETE' }, 204);
    this.#token = undefined;
  }

  async listDocuments(): Promise<CloudRecord[]> {
    const payload = await this.#request('/v1/documents', { method: 'GET' }, 200);
    if (!Array.isArray(payload)) throw new WebBackendError(200, 'RemakeBackend returned an invalid document list.');
    return payload.map(parseRecord);
  }

  async getDocument(id: string): Promise<CloudRecord> {
    if (!DOCUMENT_ID.test(id)) throw new WebBackendError(400, 'Invalid document ID.');
    return parseRecord(await this.#request(`/v1/documents/${id}`, { method: 'GET' }, 200));
  }

  async putDocument(id: string, expectedRevision: number, document: Record<string, unknown>): Promise<CloudRecord> {
    if (!DOCUMENT_ID.test(id)) throw new WebBackendError(400, 'Invalid document ID.');
    return parseRecord(await this.#request(`/v1/documents/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ expected_revision: expectedRevision, document }),
    }, 200));
  }

  async issueOverlayToken(overlayId: string): Promise<OverlayToken> {
    return parseOverlayToken(await this.#request(`/v1/overlays/${overlayId}/token`, { method: 'POST' }, 200));
  }

  async rotateOverlayToken(overlayId: string): Promise<OverlayToken> {
    return parseOverlayToken(await this.#request(`/v1/overlays/${overlayId}/token/rotate`, { method: 'POST' }, 200));
  }

  async revokeOverlayToken(overlayId: string): Promise<void> {
    await this.#request(`/v1/overlays/${overlayId}/token/revoke`, { method: 'POST' }, 204);
  }

  async publishOverlaySignal(overlayId: string, signal: OverlaySignalPayload): Promise<void> {
    await this.#request(`/v1/overlays/${overlayId}/signals`, {
      method: 'POST',
      body: JSON.stringify(signal),
    }, 204);
  }

  async listWebPlugins(): Promise<Array<{ id: string; targets?: string[] }>> {
    try {
      const payload = await this.#request('/v1/web-plugins', { method: 'GET' }, 200);
      if (!Array.isArray(payload)) return [];
      return payload.flatMap((item) => {
        if (!isPlainRecord(item) || typeof item.id !== 'string') return [];
        const targets = Array.isArray(item.targets)
          ? item.targets.filter((target): target is string => typeof target === 'string')
          : undefined;
        return [{ id: item.id, targets }];
      });
    } catch (error) {
      if (error instanceof WebBackendError && (error.status === 404 || error.status === 0)) return [];
      throw error;
    }
  }
}

function parseRecord(value: unknown): CloudRecord {
  if (!isPlainRecord(value) || typeof value.id !== 'string' || typeof value.revision !== 'number'
    || !isPlainRecord(value.document)) {
    throw new WebBackendError(200, 'RemakeBackend returned an invalid document.');
  }
  return { id: value.id, revision: value.revision, document: value.document };
}

function parseOverlayToken(value: unknown): OverlayToken {
  if (!isPlainRecord(value) || typeof value.overlayId !== 'string' || typeof value.token !== 'string' || !value.token) {
    throw new WebBackendError(200, 'RemakeBackend returned an invalid overlay token.');
  }
  return { overlayId: value.overlayId, token: value.token };
}

export function overlayPlayerUrl(token: string, relay: string, base = document.baseURI): string {
  const url = new URL('overlay.html', base);
  url.searchParams.set('token', token);
  url.searchParams.set('relay', relay);
  return url.href;
}
