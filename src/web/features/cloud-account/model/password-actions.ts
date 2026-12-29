import { ControlCallError } from '@/shared/api/control-contracts.ts';
import { WebBackendError } from '@/web-app/api/backend-client.ts';

export interface PasswordRecovery {
  mode: 'recover';
  available(): Promise<boolean>;
  request(email: string): Promise<void>;
  reset(email: string, code: string, newPassword: string): Promise<void>;
}

export interface PasswordChange {
  mode: 'change';
  email: string;
  available?(): Promise<boolean>;
  change(currentPassword: string, newPassword: string): Promise<void>;
}

export function passwordProblem(error: unknown, requesting: boolean) {
  const status = error instanceof WebBackendError ? error.status : 0;
  const code = error instanceof ControlCallError ? error.code : '';
  if (status === 429 || code === 'rate_limited') return 'loginLimited';
  if (status === 404 || code === 'reset_unavailable') return 'disabled';
  if (requesting) return 'backendUnavailable';
  if (status === 422 || code === 'password_policy') return 'different';
  if (status === 403 || code === 'invalid_credentials') return 'wrong';
  if (status === 400 || code === 'invalid_reset_code') return 'badCode';
  return 'failed';
}
