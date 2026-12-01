import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Fails for empty or whitespace-only text. */
export const notBlank: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  String(control.value ?? '').trim() ? null : { required: true };

/**
 * A contact number: digits, spaces, dashes, brackets and an optional leading +,
 * with 7 to 15 digits in total. Empty values pass, because notBlank handles those.
 * The backend applies the same rule.
 */
export const phoneNumber: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = String(control.value ?? '').trim();
  if (!value) return null;
  const allowedCharacters = /^\+?[0-9\s\-()]+$/.test(value);
  const digits = value.replace(/\D/g, '').length;
  return allowedCharacters && digits >= 7 && digits <= 15 ? null : { phone: true };
};
