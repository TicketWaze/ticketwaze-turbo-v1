/**
 * Can this be a phone number? The API decides for good and puts it in one form
 * (`services/phone_number.ts`): 8 digits are Haiti, 10 the US or Canada,
 * anything else needs its country code.
 */
export const isPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").replace(/^00/, "");
  if (!/^[+0-9 ().\-]+$/.test(value)) return false;
  if (digits.startsWith("509")) return digits.length === 11;
  return digits.length === 8
    ? !value.startsWith("+")
    : digits.length >= 9 && digits.length <= 15 && !digits.startsWith("0");
};
