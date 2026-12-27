import { expect, test } from 'vitest';
import { validRegistrationPassword } from '@/features/cloud-account/model/password.ts';

test('registration counts Unicode code points and accepts both length limits', () => {
  expect(validRegistrationPassword('🔐'.repeat(7))).toBe(false);
  expect(validRegistrationPassword('🔐'.repeat(8))).toBe(true);
  expect(validRegistrationPassword('x'.repeat(8))).toBe(true);
  expect(validRegistrationPassword('🔐'.repeat(128))).toBe(true);
  expect(validRegistrationPassword('x'.repeat(129))).toBe(false);
});
