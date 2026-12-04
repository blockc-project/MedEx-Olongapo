/**
 * Shared input rules for sign-up, profile, address and store forms.
 *
 * `filter*` functions run on every keystroke: they drop characters that are not
 * allowed and stop the text at the length limit, so wrong input can't be typed.
 * `check*` functions run on submit (and on the server) and return an error
 * message, or null when the value is fine.
 */

export const LIMITS = {
  name: 50,
  email: 254,
  landmark: 100,
  street: 150,
  shopName: 100,
  plate: 10,
} as const;

/** Trim the ends and turn runs of spaces into one space. */
export function tidySpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** While typing: no leading space and no double spaces (a single trailing space is kept). */
function tidyWhileTyping(value: string): string {
  return value.replace(/\s+/g, ' ').replace(/^ /, '');
}

/** Capital letter at the start of each word (after a space or hyphen). */
function capitalizeWords(value: string): string {
  return value.replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

// ---------------------------------------------------------------------------
// Names (first name, last name, licensed pharmacist name)
// Letters only, plus hyphen and apostrophe. No numbers. First letter capital.
// ---------------------------------------------------------------------------
export function filterName(value: string): string {
  const cleaned = value
    .replace(/[‘’]/g, "'") // curly apostrophes -> straight
    .replace(/[^\p{L}\s'-]/gu, '') // only letters, spaces, ' and -
    .replace(/'{2,}/g, "'")
    .replace(/-{2,}/g, '-');
  return capitalizeWords(tidyWhileTyping(cleaned)).slice(0, LIMITS.name);
}

// ---------------------------------------------------------------------------
// Mobile number
// Only digits and a leading +. +63... allows 12 digits, otherwise 11 digits.
// ---------------------------------------------------------------------------
export function filterMobile(value: string): string {
  const hasPlus = value.trimStart().startsWith('+');
  const digits = value.replace(/\D/g, '');
  return hasPlus ? `+${digits.slice(0, 12)}` : digits.slice(0, 11);
}

export function checkMobile(value: string): string | null {
  const v = value.trim();
  if (/^\+639\d{9}$/.test(v) || /^09\d{9}$/.test(v)) return null;
  if (v.startsWith('+')) return 'Mobile number must be +63 followed by 10 digits (e.g. +639171234567).';
  return 'Mobile number must be 11 digits starting with 09 (e.g. 09171234567).';
}

// ---------------------------------------------------------------------------
// Gmail: no spaces, max 254 characters, must end with @gmail.com
// ---------------------------------------------------------------------------
export function filterEmail(value: string): string {
  return value.replace(/\s/g, '').slice(0, LIMITS.email);
}

export function checkGmail(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (v.length > LIMITS.email) return `Email must be at most ${LIMITS.email} characters.`;
  if (/\s/.test(v)) return 'Email cannot contain spaces.';
  if (!/^[a-z0-9](?:[a-z0-9._+-]*[a-z0-9])?@gmail\.com$/.test(v) || v.includes('..')) {
    return 'Use a valid @gmail.com address (e.g. juandelacruz@gmail.com).';
  }
  return null;
}

// ---------------------------------------------------------------------------
// Landmark (home or store) — optional, max 100.
// Letters, numbers and normal punctuation only.
// ---------------------------------------------------------------------------
export function filterLandmark(value: string): string {
  const cleaned = value.replace(/[^\p{L}\p{N}\s.,'"\-#&()/:;!?]/gu, '');
  return tidyWhileTyping(cleaned).slice(0, LIMITS.landmark);
}

/**
 * Basic checks that a landmark looks like a real place description:
 * has real words, is not keyboard mashing, and is not a link or phone number.
 */
export function checkLandmark(value: string): string | null {
  const v = tidySpaces(value);
  if (!v) return null; // optional
  if (v.length > LIMITS.landmark) return `Landmark must be at most ${LIMITS.landmark} characters.`;
  if (/[^\p{L}\p{N}\s.,'"\-#&()/:;!?]/u.test(v)) {
    return 'Landmark can only use letters, numbers and normal punctuation.';
  }
  const letters = (v.match(/\p{L}/gu) || []).length;
  if (letters < 3) return 'Landmark should describe a place in words (e.g. Near SM City Olongapo).';
  if (/(.)\1{3,}/u.test(v.replace(/\s/g, ''))) {
    return 'Landmark looks invalid (too many repeated characters).';
  }
  if (/https?:|www\.|\.(com|net|ph|org)\b|@/i.test(v)) return 'Landmark cannot contain links or emails.';
  if (/\d{7,}/.test(v.replace(/[\s-]/g, ''))) return 'Landmark cannot contain a phone number.';
  return null;
}

// ---------------------------------------------------------------------------
// House number & street / Store street — max 150, any characters allowed.
// ---------------------------------------------------------------------------
export function filterStreet(value: string): string {
  return tidyWhileTyping(value).slice(0, LIMITS.street);
}

export function checkStreet(value: string, required = true): string | null {
  const v = tidySpaces(value);
  if (!v) return required ? 'House number & street is required.' : null;
  if (v.length > LIMITS.street) return `Street must be at most ${LIMITS.street} characters.`;
  return null;
}

// ---------------------------------------------------------------------------
// Pharmacy name — letters, numbers, spaces and & ' - . , ( ) only. Max 100.
// ---------------------------------------------------------------------------
export function filterShopName(value: string): string {
  const cleaned = value.replace(/[^\p{L}\p{N}\s&'\-.,()]/gu, '');
  const tidy = tidyWhileTyping(cleaned);
  return (tidy.charAt(0).toUpperCase() + tidy.slice(1)).slice(0, LIMITS.shopName);
}

export function checkShopName(value: string): string | null {
  const v = tidySpaces(value);
  if (!v) return 'Pharmacy name is required.';
  if (v.length > LIMITS.shopName) return `Pharmacy name must be at most ${LIMITS.shopName} characters.`;
  if (/[^\p{L}\p{N}\s&'\-.,()]/u.test(v)) return 'Pharmacy name can only use letters, numbers and & \' - . , ( ).';
  if ((v.match(/\p{L}/gu) || []).length < 3) return 'Pharmacy name must contain real words.';
  return null;
}

// ---------------------------------------------------------------------------
// LTO plate — uppercase letters and numbers only, no spaces, max 10.
// ---------------------------------------------------------------------------
export function filterPlate(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LIMITS.plate);
}
