import { integer, literal, maxLength, minLength, number, object, pipe, string } from 'valibot';

import { ADMIN_TOKEN_LIMITS } from '@/constants/admin';

export const adminSessionPayloadSchema = object({
  v: literal(1),
  iat: pipe(number(), integer()),
  exp: pipe(number(), integer()),
  jti: pipe(string(), minLength(16), maxLength(64)),
});

export const adminLoginBodySchema = object({
  token: pipe(string(), minLength(1), maxLength(ADMIN_TOKEN_LIMITS.maxInputLength)),
});
