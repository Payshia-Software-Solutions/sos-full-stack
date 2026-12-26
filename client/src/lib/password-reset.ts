import { LMS_API_URL } from '@/lib/config';

/** What to tell the user. fetch throws a TypeError when it gets no answer at all. */
export const problemText = (problem: unknown, fallback: string): string =>
  problem instanceof TypeError
    ? 'Could not reach the server. Check your internet connection and try again.'
    : (problem instanceof Error && problem.message) || fallback;

const call = async (path: string, body?: object) => {
  const response = await fetch(`${LMS_API_URL}/password-reset/${path}`, body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message || 'The server had a problem. Try again in a moment.');
  return data;
};

/** Sends a code by SMS. `who` is a student number, a phone number or an email. */
export const requestCode = async (who: string): Promise<{ studentNumber: string; phone: string }> => {
  const data = await call('request-otp', { identifier: who });
  if (data.sms_status === 'error') throw new Error('The SMS could not be sent. Try again in a moment.');
  return { studentNumber: data.student_number || who, phone: data.masked_phone || '' };
};

/** Returns the token that allows a new password. */
export const checkCode = async (studentNumber: string, code: string): Promise<string> =>
  (await call('verify-otp', { student_number: studentNumber, otp: code })).token;

/** Returns the student number that a reset link is for. */
export const checkLink = async (token: string): Promise<string> => {
  const data = await call(`validate-token?token=${encodeURIComponent(token)}`);
  if (!data.valid) throw new Error(data.message || 'This link does not work any more.');
  return data.student_number || '';
};

export const saveNewPassword = (token: string, password: string) => call('reset', { token, new_password: password });

/** Why this password cannot be saved, or an empty text. */
export const passwordProblem = (password: string, repeated: string): string => {
  // The server cuts these spaces off, and the login then does not match
  if (password !== password.trim()) return 'The password cannot start or end with a space.';
  if (password.length < 6) return 'Use at least 6 characters.';
  if (password !== repeated) return 'The two passwords are not the same.';
  return '';
};
