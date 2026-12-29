import { isPlainRecord } from '@/shared/api/control-wire.ts';

export type HostedPlan = {
  readonly limits: { readonly free: number; readonly pro: number };
  readonly owner: string;
  readonly email: string;
  readonly verified: boolean;
  readonly hasPassword?: boolean;
  readonly googleLinked?: boolean;
  readonly verificationEnabled: boolean;
  readonly betaAvailable: boolean;
} & (
  | { readonly plan: 'free'; readonly source: 'free'; readonly expiresAt: null }
  | { readonly plan: 'pro'; readonly source: 'beta' | 'supporter'; readonly expiresAt: number }
);

export type DeletionProof = { password: string } | { credential: string; nonce: string };

export interface HostedMembership {
  deleteChallenge?(signal: AbortSignal): Promise<{ clientId: string; nonce: string }>;
  changePassword?(currentPassword: string, newPassword: string): Promise<void>;
  deleteAccount?(proof: DeletionProof): Promise<void>;
  load(signal: AbortSignal): Promise<HostedPlan | undefined>;
  requestVerification(signal: AbortSignal): Promise<{ expiresIn: number; retryAfter: number }>;
  confirmVerification(code: string, signal: AbortSignal): Promise<void>;
}

const lastRepresentableUtcSecond = Date.UTC(9999, 11, 31, 23, 59, 59) / 1000;
const ownerPattern = /^u-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function validVerificationCode(code: string) {
  return /^[0-9]{8}$/.test(code);
}

export function parseVerificationWindow(value: unknown) {
  if (!isPlainRecord(value)) return;
  const { expires_in: expiresIn, retry_after: retryAfter } = value;
  if (!positiveInteger(expiresIn) || !positiveInteger(retryAfter) || retryAfter > expiresIn) return;
  return { expiresIn, retryAfter };
}

export function parseHostedPlan(value: unknown): HostedPlan | undefined {
  if (!isPlainRecord(value) || !isPlainRecord(value.overlay_history_limits)) return;
  const { free, pro } = value.overlay_history_limits;
  if (!positiveInteger(free) || !positiveInteger(pro) || pro <= free) return;
  const { plan, source, expires_at: expiresAt, owner, email, email_verified: verified,
    email_verification_enabled: verificationEnabled, beta_available: betaAvailable } = value;
  if (typeof owner !== 'string' || !ownerPattern.test(owner) || typeof email !== 'string' || !email.trim()
    || typeof verified !== 'boolean' || typeof verificationEnabled !== 'boolean' || typeof betaAvailable !== 'boolean'
    || (verified && betaAvailable)) return;
  const account = {
    owner, email, verified, verificationEnabled, betaAvailable, limits: { free, pro },
    // Older deployments omit the methods. Never infer them from verification.
    ...(typeof value.has_password === 'boolean' ? { hasPassword: value.has_password } : {}),
    ...(typeof value.google_linked === 'boolean' ? { googleLinked: value.google_linked } : {}),
  };
  if (plan === 'free' && source === 'free' && expiresAt === null) {
    return { ...account, plan, source, expiresAt };
  }
  if (plan === 'pro' && (source === 'beta' || source === 'supporter') && positiveInteger(expiresAt)
    && expiresAt <= lastRepresentableUtcSecond && expiresAt * 1000 > Date.now()) {
    return { ...account, plan, source, expiresAt };
  }
}
