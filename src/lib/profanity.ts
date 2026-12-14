// Abuse filter for live chat: English, Hindi, Bangla (script) and Banglish.
// Tolerates letter repeats ("fuuuck"), spaced letters ("f u c k"), leet digits ("f4ck") and separators.
// Matching is token based so harmless words ("class", "assistant", "a bit chatty", "balance") never match.

const collapse = (s: string) => s.replace(/(.)\1+/g, "$1");

/** Latin words that are abusive anywhere inside a single word (long / distinctive stems). */
const LATIN_STEMS = [
  "fuck", "fcuk", "fukc", "phuck", "bitch", "biatch", "bastard", "asshole", "whore", "faggot", "nigger", "nigga", "motherfucker", "motherfuker",
  "madarchod", "maderchod", "madarchud", "madarcod", "madarcud", "maderchud", "kankir", "kanki", "madharchod", "bhenchod", "behenchod", "behnchod", "bhenchodh",
  "bhosdike", "bhosdika", "bosdike", "chutiya", "chutiye", "chutia", "chutmarani", "chotmarani", "chodmarani",
  "bokachoda", "bokacoda", "bokachuda", "bokachodh", "bokacuda", "khanki", "khankir", "khankirpola",
  "achoda", "chodna", "chodnar", "haramjada", "haramzada", "haramkhor", "kuttarbacha", "kutterbacha",
  "shuorerbacha", "suorerbacha", "shuarerbacha", "gaandu", "bhadwa", "bhosdi", "chudirvai", "chudirbhai",
  "magirpola", "nodirpola", "nodirbacha", "magirbacha", "khankimagi", "baishamagi", "chudmarani", "gudmarani", "podmarani",
  "chodachudi", "chudachudi", "bhatarkhaki", "vatarkhaki", "bessamagi", "randikhana", "lawra", "lewra",
];

/** Latin words that only count as a whole word (short or ambiguous as substrings). */
const LATIN_WORDS = [
  "cunt", "dick", "cock", "shit", "pussy", "slut", "wanker", "fuk", "fck", "fuc", "fak", "phuk", "fcku", "magi", "magir", "chude", "cude", "chudi", "chuda",
  "chudir", "chudbo", "chudbi", "chudi", "chudse", "chudsi", "chudum", "chodi", "choda", "codi", "coda", "nodi", "nodir", "baisha", "baishar", "beshya", "bessha", "beshyar", "gandu", "randi",
  "harami", "haramir", "lund", "lauda", "loda", "lavda", "bhosda", "kamina", "kutta", "kutiya", "houye", "houyer", "hauya",
  "shouwa", "souwa", "chod", "chodu", "gand", "gaand", "jhatu", "madarchod", "chuthmarani", "chutmarani",
  "guder", "podmara", "bal", "bale", "baler", "bhatar", "vatar", "khanki", "khanky",
  "dhoner", "nunu", "vuda", "bhuda", "voda", "chuto", "chut", "suar", "shuor", "kuttar", "tits", "boobs", "porn",
];

/** Multi-word Latin phrases (also accepted when typed as one word). */
const LATIN_PHRASES = [
  "tor maira", "tor mayre", "tor mayere", "tor maire", "amr bal", "amar bal", "amr bal korbe", "amr bal korba", "amar bal korbo",
  "tor mar khali gor", "tor nanir khali gor", "tor naner khali gor", "tor nani khali gor", "magir pola", "khankir pola",
  "noder pola", "nodir pola", "baishar pola", "vaishar pola", "kutter bacha", "kuttar bacha", "kutta r bacha", "suorer bacha",
  "shuorer bacha", "chodnar pola", "chodna pola", "houyer pola", "houyer nati", "houyer nate", "tor shouwa", "tor souwa",
  "tor maire bap", "tor mayere bap", "chuder vai", "chudir vai", "chuder bhai", "chudir bhai", "chout mareen", "chut marani",
  "son of a bitch", "madar chod", "mader chod", "bhen chod", "behen chod", "boka choda", "boka coda", "fuck you", "tor baper",
  "haramir pola", "beshyar pola", "teri maa ki", "teri ma ki", "tor ma ke", "fuck your mom", "fuck your sister",
  "tor mare chudi", "tor maare chudi", "tor bon re chudi", "tor boner", "tor mayer gud", "tor mar gud", "gud mara", "pod mara",
  "bal chal", "baler admin", "tor dhon", "chudi tore", "tore chudi", "tor nani re", "tor ammu re",
];

const BN_STEMS = [
  "মাদারচোদ", "মাদারচুদ", "খানকি", "বোকাচোদা", "বোকাচুদা", "চোদনা", "চুতমারানি", "চোতমারানি", "হারামজাদা",
  "চুতিয়া", "চুদিরভাই", "চুদির", "বেশ্যা", "গান্ডু", "আচোদা", "চোদনার", "চুদাচুদি", "চোদাচুদি", "চুদমারানি", "গুদমারানি",
  "পোদমারানি", "ভাতারখাকি", "মাগিবাজ", "খানকিমাগি", "চুদতে", "চুদাইয়া", "চুদাই", "চোদাই", "চুদমু", "চুদুম", "চুদছি",
  "চুদব", "চুদিস", "চুদস", "চুদছ", "শুয়োরেরবাচ্চা", "কুত্তারবাচ্চা", "মাগিরপোলা", "নডিরপোলা", "খানকিরপোলা", "হাউয়ারপোলা",
];
const BN_WORDS = [
  "চুদি", "চুদা", "চুদে", "চুদ", "চুদবো", "চোদা", "চোদ", "চোদন", "নডি", "নডির", "মাগি", "মাগির", "সাওয়া", "শাওয়া", "হাউয়া", "হাউয়ার",
  "ফাক", "হারামি", "বাইশ্যা", "বাইশ্যার", "ভাইশ্যা", "ভাইশ্যার", "গুদ", "গুদে", "গুদের", "পোদ", "পোদে", "পোদের", "বাল", "বালের", "বালে",
  "ভাতার", "ধোন", "ধোনের", "নুনু", "ভোদা", "ভুদা", "বোদা", "চুত", "চোত", "শুয়োর", "কুত্তা", "কুত্তি", "রেন্ডি", "লেওড়া", "লেওরা", "লাওড়া",
];
const BN_PHRASES = [
  "তোর মায়েরে", "তোর মায়ের", "খানকির পোলা", "মাগির পোলা", "নডির পোলা", "শুয়োরের বাচ্চা", "কুত্তার বাচ্চা", "চোদনার পোলা",
  "ফাক ইউ", "ফাক ইউর মম", "ফাক ইউর সিস্টার", "ফাক ইউ বিচ", "সন অফ এ বিচ", "তোর মার খালি ঘর", "তোর নানির খালি ঘর",
  "আমার বাল", "আমার বাল করবি", "আমার বাল করবা", "হাউয়ার পোলা", "হাউয়ার নাতি", "তোর সাওয়া", "তোর মায়েরে বাপ",
  "চুদির ভাই", "চুদের ভাই", "চুত মারানি", "চোত মারানি", "ভাইশ্যার পোলা", "বাইশ্যার পোলা", "তোর মারে", "তোর বোনরে", "তোর বইনরে",
];

const HI_STEMS = ["मादरचोद", "बहनचोद", "भोसड़ी", "भोसडी", "चूतिया", "चुतिया", "गांडू", "गान्डू", "हरामज़ादा", "हरामजादा", "लौड़ा"];
const HI_WORDS = ["रंडी", "हरामी", "लोड़ा", "लंड", "चोद", "गांड", "कमीना", "कमीने"];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "|": "i", "*": "u" };

/** Bangla spelling unification: long vowels to short, nukta/chandrabindu/hasanta dropped, য় -> য. */
function bn(s: string) {
  return s.normalize("NFC")
    .replace(/\u09c0/g, "\u09bf").replace(/\u09c2/g, "\u09c1").replace(/\u0988/g, "\u0987").replace(/\u098a/g, "\u0989")
    .replace(/\u09df/g, "\u09af").replace(/[\u0981\u09bc\u09cd]/g, "").replace(/ড়/g, "ড").replace(/ঢ়/g, "ঢ")
    .replace(/[শষ]/g, "স").replace(/ণ/g, "ন").replace(/[\u0995](?=\u09cd)/g, "ক");
}
const bnTok = (w: string) => (/[\u0980-\u09ff]/.test(w) ? bn(w).replace(/(.)\1+/g, "$1") : w);

function tokens(text: string, leet: boolean): string[] {
  let s = text.normalize("NFKC").toLowerCase().replace(/[\u200b-\u200f\u2060\ufeff]/g, "");
  if (leet) s = s.replace(/[013457@$!|*]/g, (c) => LEET[c] ?? c);
  // keep letters from Latin, Bangla and Devanagari; everything else separates words
  s = s.replace(/[^a-z\u0980-\u09ff\u0900-\u097f]+/g, " ").trim();
  const raw = s.split(/\s+/).filter(Boolean);
  // glue runs of single Latin letters: "f u c k" -> "fuck"
  const out: string[] = [];
  let run = "";
  for (const w of raw) {
    if (/^[a-z]$/.test(w)) { run += w; continue; }
    if (run) { out.push(run); run = ""; }
    out.push(w);
  }
  if (run) out.push(run);
  return out.map((w) => (/^[a-z]+$/.test(w) ? collapse(w) : bnTok(w)));
}

const prep = (list: string[]) => list.map((w) => (/^[a-z ]+$/.test(w) ? w.split(" ").map(collapse).join(" ") : w.split(" ").map(bnTok).join(" ")));
const stems = [...prep(LATIN_STEMS), ...prep(BN_STEMS), ...HI_STEMS];
const words = new Set([...prep(LATIN_WORDS), ...prep(BN_WORDS), ...HI_WORDS]);
const phrases = [...prep(LATIN_PHRASES), ...prep(BN_PHRASES)];
// a phrase typed without spaces is still abusive
for (const p of phrases) words.add(p.replace(/ /g, ""));

function hit(t: string): string | null {
  if (words.has(t)) return t;
  for (const st of stems) if (t.includes(st)) return st;
  return null;
}

/** Returns the matched abusive term, or null when the text is clean. */
export function findProfanity(text: string): string | null {
  if (!text) return null;
  for (const leet of [false, true]) {
    const toks = tokens(text, leet);
    if (!toks.length) continue;
    for (const t of toks) { const h = hit(t); if (h) return h; }
    // split-word bypass: "fu ck", "চু দী", "চু,দী" — join short fragments with their neighbours
    for (let i = 0; i < toks.length; i++) {
      let joined = toks[i]!;
      for (let j = i + 1; j < Math.min(toks.length, i + 4); j++) {
        if (toks[j - 1]!.length > 3 || toks[j]!.length > 3) break;
        joined += toks[j]!;
        const c = /^[a-z]+$/.test(joined) ? collapse(joined) : bnTok(joined);
        const h = hit(c); if (h) return h;
      }
    }
    const joined = ` ${toks.join(" ")} `;
    for (const p of phrases) if (joined.includes(` ${p} `)) return p;
  }
  return null;
}

export const containsProfanity = (text: string) => findProfanity(text) !== null;
