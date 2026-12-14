/** Login brute-force rules: 5 wrong passwords within 1 hour lock that Gmail for 2 days. */
export const LOGIN_MAX_FAILS = 5;
export const LOGIN_FAIL_WINDOW_MS = 60 * 60_000;
export const LOGIN_LOCK_MS = 2 * 24 * 60 * 60_000;
export const LOCK_MSG = "বারবার ভুল পাসওয়ার্ড দেওয়ায় এই Gmail ২ দিনের জন্য লক করা হয়েছে। Forgot password দিয়ে পাসওয়ার্ড রিসেট করুন বা সাপোর্টে যোগাযোগ করুন।";
export const shouldLock = (failsInWindow: number) => failsInWindow >= LOGIN_MAX_FAILS;
