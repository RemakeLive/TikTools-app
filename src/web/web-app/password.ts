export const minPasswordLength = 8;
export const maxPasswordLength = 128;

export function validRegistrationPassword(password: string): boolean {
  // Match the backend's Unicode scalar count, including non-BMP characters.
  const length = Array.from(password).length;
  return length >= minPasswordLength && length <= maxPasswordLength;
}
