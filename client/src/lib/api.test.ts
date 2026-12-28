import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/en';
import { et } from '@/i18n/et';
import { ru } from '@/i18n/ru';
import { ApiError, apiErrorMessage } from './api';

describe('apiErrorMessage', () => {
  it('#129: a too large request is explained in the user language', () => {
    const err = new ApiError(413, 'Request is too large', 'PAYLOAD_TOO_LARGE');
    for (const t of [en, et, ru]) {
      expect(t.errors.tooLarge).toBeTruthy();
      expect(apiErrorMessage(err, t)).toBe(t.errors.tooLarge);
    }
  });
});
