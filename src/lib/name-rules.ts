import { z } from "zod";

/** Display names: max 15 characters, letters (any language), marks, digits, space, dot, dash, underscore. No HTML or symbols. */
export const NAME_MAX = 15;
const NAME_RE = /^[\p{L}\p{M}\p{N} ._-]+$/u;

export function isValidName(raw: string): boolean {
  const s = raw.trim();
  return [...s].length >= 1 && [...s].length <= NAME_MAX && NAME_RE.test(s);
}

export const NAME_ERR = "নাম সর্বোচ্চ ১৫ অক্ষর হতে পারবে, শুধু অক্ষর, সংখ্যা ও স্পেস ব্যবহার করুন।";

export const nameSchema = z.string().trim().min(1).max(NAME_MAX).regex(NAME_RE, NAME_ERR);
