export const hostedAccount = {
  owner: 'u-00000000-0000-4000-8000-000000000001',
  email: 'studio@example.invalid',
} as const;

export const verifiedAccount = {
  ...hostedAccount,
  email_verified: true,
  email_verification_enabled: true,
  beta_available: false,
} as const;
