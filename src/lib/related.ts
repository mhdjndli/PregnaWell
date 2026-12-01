// Pure helpers for article-to-article linking. Kept free of server-only/pg
// imports so they can be exercised directly.
//
// - relatedPosts: picks the posts most on-topic with the current one, so every
//   article links into its own topic cluster (cheese, iron, gestational
//   diabetes…) instead of being an internal-link dead end.
// - closestSlug: maps a mangled slug (typos, mixed scripts, truncations that
//   AI answers and translated results cite) to the real article.

type Linkable = {
  slug: string;
  title: string;
  category: string | null;
  tags: string[];
};

// Arabic letter variants people (and models) swap freely: hamza forms,
// taa marbuta / haa, alif maqsura / yaa. Diacritics and tatweel are dropped.
function normalizeArabic(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFC")
    .replace(/[ـً-ٰٟ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي");
}

const STOPWORDS = new Set([
  // Arabic
  "في", "من", "على", "عن", "الى", "او", "ام", "ما", "ماذا", "متي", "هل", "كيف",
  "لماذا", "مع", "بعد", "قبل", "اثناء", "خلال", "التي", "الذي", "هذه", "هذا",
  "و", "لا", "ان", "انت", "لك", "دليلك", "دليل", "فعلا", "حقا", "كل", "اي",
  // English
  "the", "a", "an", "and", "or", "of", "in", "on", "to", "for", "is", "it",
  "what", "when", "how", "does", "do", "your", "you", "with", "after", "before",
  "during", "vs", "really", "actually", "guide", "why", "can", "are", "be",
]);

// Content words of a title, with the Arabic definite article and common
// one-letter prefixes (و، ب، ل) stripped so "الجبن" and "للجبن" match.
function terms(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of normalizeArabic(text).split(/[^\p{L}\p{N}]+/u)) {
    if (!raw) continue;
    let w = raw;
    if (/^[؀-ۿ]/.test(w)) {
      w = w.replace(/^(وال|بال|كال|فال|لل|ال)/, "");
      if (w.length > 4) w = w.replace(/^[وبل](?=\S{3,})/, "");
      // Feminine/plural endings so حامل / الحامل / للحامل collapse together.
      w = w.replace(/(ات|ه)$/, "");
    } else if (w.length > 4) {
      w = w.replace(/(es|s)$/, "");
    }
    if (w.length < 2 || STOPWORDS.has(w)) continue;
    out.add(w);
  }
  return out;
}

// Words so common in this site's titles that sharing them says nothing about
// topic ("safe", "benefits", "numbers", "discover"…).
const GENERIC = new Set([
  "حامل", "حمل", "ام", "امن", "امنه", "طبيعي", "ارقام", "فرق", "فوايد", "اضرار",
  "انواع", "نصايح", "صحي", "صحتك", "صحه", "مثالي", "اكتشفي", "تعرفي", "افضل",
  "صحيح", "شامل", "عملي", "علمي", "ادل", "جنين", "جنينك", "طفلك", "جسمك", "حملك",
  "متي", "يجب", "تحتاجين", "مبني", "حقيق", "خطوات",
  "pregnancy", "pregnant", "safe", "safety", "benefit", "really", "evidence",
  "right", "correct", "number", "need", "impact", "affect", "first", "when",
]);

// The site's topic clusters. Sharing one outweighs any amount of word
// overlap, so a cheese article links to cheese articles first.
const TOPICS: RegExp[] = [
  /جبن|اجبان|cheese|حلوم|فيتا|رومي|brie|feta/,
  /حديد|iron|انيميا|فقر الدم|anemi/,
  /اوميغا|اوميجا|omega|dha|سمك|fish/,
  /سكري|سكر الحمل|سكر الدم|diabet|blood sugar|glucose|انسولين|insulin/,
  /محليات|سكر مضاف|اسماء السكر|ستيفيا|sweetener|added sugar|حلويات|مدمن/,
  /حليب|لبن|milk|dairy|كالسيوم|calcium/,
  /خصوب|fertil|ivf|انابيب|iui|hpo|اباض|ovulat|مبيض/,
  /وزن|weight|bmi|كتله/,
  /رضاع|مرضع|رضيع|breastfeed|newborn|baby|حليبها/,
  /قبل الحمل|لتحضير|تحضير الجسم|preconception|before pregnancy|تحاليل|فحوص/,
  /دهون|سمن|زيوت|fats?\b|ghee/,
];

function topicsOf(text: string): Set<number> {
  const t = normalizeArabic(text);
  const out = new Set<number>();
  TOPICS.forEach((re, i) => {
    if (re.test(t)) out.add(i);
  });
  return out;
}

export function relatedPosts<T extends Linkable>(current: Linkable, pool: T[], limit = 3): T[] {
  const myText = `${current.title} ${current.slug.replace(/-/g, " ")}`;
  const mine = terms(myText);
  const myTopics = topicsOf(myText);
  const myTags = new Set(current.tags.map((t) => normalizeArabic(t)));
  const scored: { post: T; score: number }[] = [];
  for (const post of pool) {
    if (post.slug === current.slug) continue;
    const text = `${post.title} ${post.slug.replace(/-/g, " ")}`;
    const theirs = terms(text);
    let score = 0;
    for (const topic of topicsOf(text)) if (myTopics.has(topic)) score += 6;
    for (const t of theirs) {
      if (!mine.has(t)) continue;
      score += GENERIC.has(t) ? 0.2 : 1.5;
    }
    for (const tag of post.tags) if (myTags.has(normalizeArabic(tag))) score += 2;
    if (current.category && post.category === current.category) score += 1;
    if (score > 0) scored.push({ post, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.post);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const A = [...a];
  const B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, i) => i);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[B.length];
}

// The live slug a mangled one most plausibly meant, or null when nothing is
// close enough or two candidates are too close to call (a wrong 301 is worse
// than a 404).
export function closestSlug(input: string, slugs: string[]): string | null {
  const target = normalizeArabic(input);
  if ([...target].length < 8) return null;
  let best: { slug: string; sim: number } | null = null;
  let second = 0;
  for (const slug of slugs) {
    const s = normalizeArabic(slug);
    const len = Math.max([...s].length, [...target].length);
    const sim = 1 - levenshtein(s, target) / len;
    if (!best || sim > best.sim) {
      second = best?.sim ?? second;
      best = { slug, sim };
    } else if (sim > second) {
      second = sim;
    }
  }
  if (!best || best.sim < 0.8 || best.sim - second < 0.1) return null;
  return best.slug;
}
