export type QualityTier = "tier1" | "tier2" | "tier3";
export type AIProvider = "openai" | "gemini";

export interface Language {
  code: string;
  name: string;
  native: string;
  flag: string;
  tier: QualityTier;
  bestProvider?: AIProvider; // Recommended provider for best quality
}

// YouTube auto-caption supported languages (~13 languages)
// These are the only languages YouTube can auto-generate captions for
export const YOUTUBE_TRANSCRIPT_SUPPORTED = [
  "en", // English
  "es", // Spanish
  "fr", // French
  "de", // German
  "it", // Italian
  "pt", // Portuguese
  "ru", // Russian
  "ja", // Japanese
  "ko", // Korean
  "nl", // Dutch
  "id", // Indonesian
  "tr", // Turkish
  "vi", // Vietnamese
];

/**
 * Check if YouTube supports auto-captions for this language
 */
export function isTranscriptSupported(langCode: string | null): boolean {
  if (!langCode) return true; // Assume supported if unknown
  return YOUTUBE_TRANSCRIPT_SUPPORTED.includes(langCode.toLowerCase());
}

// 100+ languages supported across AI providers
// Tier1: Excellent quality across all providers
// Tier2: Good quality, may vary by provider
// Tier3: Experimental, Google Gemini usually best
export const OUTPUT_LANGUAGES: Language[] = [
  // ============================================================
  // TIER 1: Excellent Quality - All AI models excel
  // ============================================================

  // Major World Languages
  { code: "en", name: "English", native: "English", flag: "🇺🇸", tier: "tier1" },
  { code: "es", name: "Spanish", native: "Español", flag: "🇪🇸", tier: "tier1" },
  { code: "fr", name: "French", native: "Français", flag: "🇫🇷", tier: "tier1" },
  { code: "de", name: "German", native: "Deutsch", flag: "🇩🇪", tier: "tier1" },
  {
    code: "it",
    name: "Italian",
    native: "Italiano",
    flag: "🇮🇹",
    tier: "tier1",
  },
  {
    code: "pt",
    name: "Portuguese (Brazil)",
    native: "Português",
    flag: "🇧🇷",
    tier: "tier1",
  },
  {
    code: "pt-PT",
    name: "Portuguese (Portugal)",
    native: "Português",
    flag: "🇵🇹",
    tier: "tier1",
  },
  {
    code: "nl",
    name: "Dutch",
    native: "Nederlands",
    flag: "🇳🇱",
    tier: "tier1",
  },
  { code: "ru", name: "Russian", native: "Русский", flag: "🇷🇺", tier: "tier1" },
  { code: "pl", name: "Polish", native: "Polski", flag: "🇵🇱", tier: "tier1" },

  // East Asian - Excellent support
  { code: "ko", name: "Korean", native: "한국어", flag: "🇰🇷", tier: "tier1" },
  { code: "ja", name: "Japanese", native: "日本語", flag: "🇯🇵", tier: "tier1" },
  {
    code: "zh",
    name: "Chinese (Simplified)",
    native: "简体中文",
    flag: "🇨🇳",
    tier: "tier1",
  },
  {
    code: "zh-TW",
    name: "Chinese (Traditional)",
    native: "繁體中文",
    flag: "🇹🇼",
    tier: "tier1",
  },

  // Southeast Asian - Strong support
  {
    code: "vi",
    name: "Vietnamese",
    native: "Tiếng Việt",
    flag: "🇻🇳",
    tier: "tier1",
  },
  { code: "th", name: "Thai", native: "ไทย", flag: "🇹🇭", tier: "tier1" },
  {
    code: "id",
    name: "Indonesian",
    native: "Bahasa Indonesia",
    flag: "🇮🇩",
    tier: "tier1",
  },
  {
    code: "ms",
    name: "Malay",
    native: "Bahasa Melayu",
    flag: "🇲🇾",
    tier: "tier1",
  },
  {
    code: "tl",
    name: "Filipino/Tagalog",
    native: "Filipino",
    flag: "🇵🇭",
    tier: "tier1",
  },

  // Middle Eastern - Strong support
  { code: "ar", name: "Arabic", native: "العربية", flag: "🇸🇦", tier: "tier1" },
  { code: "he", name: "Hebrew", native: "עברית", flag: "🇮🇱", tier: "tier1" },
  { code: "tr", name: "Turkish", native: "Türkçe", flag: "🇹🇷", tier: "tier1" },
  {
    code: "fa",
    name: "Persian/Farsi",
    native: "فارسی",
    flag: "🇮🇷",
    tier: "tier1",
  },

  // South Asian - Strong support
  { code: "hi", name: "Hindi", native: "हिन्दी", flag: "🇮🇳", tier: "tier1" },
  { code: "bn", name: "Bengali", native: "বাংলা", flag: "🇧🇩", tier: "tier1" },
  { code: "ta", name: "Tamil", native: "தமிழ்", flag: "🇮🇳", tier: "tier1" },
  { code: "ur", name: "Urdu", native: "اردو", flag: "🇵🇰", tier: "tier1" },

  // European - Strong support
  {
    code: "uk",
    name: "Ukrainian",
    native: "Українська",
    flag: "🇺🇦",
    tier: "tier1",
  },
  { code: "cs", name: "Czech", native: "Čeština", flag: "🇨🇿", tier: "tier1" },
  { code: "ro", name: "Romanian", native: "Română", flag: "🇷🇴", tier: "tier1" },
  {
    code: "hu",
    name: "Hungarian",
    native: "Magyar",
    flag: "🇭🇺",
    tier: "tier1",
  },
  { code: "el", name: "Greek", native: "Ελληνικά", flag: "🇬🇷", tier: "tier1" },
  { code: "sv", name: "Swedish", native: "Svenska", flag: "🇸🇪", tier: "tier1" },
  { code: "da", name: "Danish", native: "Dansk", flag: "🇩🇰", tier: "tier1" },
  { code: "no", name: "Norwegian", native: "Norsk", flag: "🇳🇴", tier: "tier1" },
  { code: "fi", name: "Finnish", native: "Suomi", flag: "🇫🇮", tier: "tier1" },
  {
    code: "sk",
    name: "Slovak",
    native: "Slovenčina",
    flag: "🇸🇰",
    tier: "tier1",
  },
  {
    code: "bg",
    name: "Bulgarian",
    native: "Български",
    flag: "🇧🇬",
    tier: "tier1",
  },
  {
    code: "hr",
    name: "Croatian",
    native: "Hrvatski",
    flag: "🇭🇷",
    tier: "tier1",
  },
  {
    code: "sl",
    name: "Slovenian",
    native: "Slovenščina",
    flag: "🇸🇮",
    tier: "tier1",
  },
  { code: "et", name: "Estonian", native: "Eesti", flag: "🇪🇪", tier: "tier1" },
  {
    code: "lv",
    name: "Latvian",
    native: "Latviešu",
    flag: "🇱🇻",
    tier: "tier1",
  },
  {
    code: "lt",
    name: "Lithuanian",
    native: "Lietuvių",
    flag: "🇱🇹",
    tier: "tier1",
  },

  // African - Good support
  {
    code: "sw",
    name: "Swahili",
    native: "Kiswahili",
    flag: "🇰🇪",
    tier: "tier1",
  },
  {
    code: "af",
    name: "Afrikaans",
    native: "Afrikaans",
    flag: "🇿🇦",
    tier: "tier1",
  },

  // ============================================================
  // TIER 2: Good Quality - May vary by provider
  // ============================================================

  // Southeast Asian - Google Gemini recommended
  {
    code: "my",
    name: "Burmese/Myanmar",
    native: "မြန်မာဘာသာ",
    flag: "🇲🇲",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "km",
    name: "Khmer",
    native: "ភាសាខ្មែរ",
    flag: "🇰🇭",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "lo",
    name: "Lao",
    native: "ລາວ",
    flag: "🇱🇦",
    tier: "tier2",
    bestProvider: "gemini",
  },

  // South Asian - Expanded
  { code: "te", name: "Telugu", native: "తెలుగు", flag: "🇮🇳", tier: "tier2" },
  { code: "mr", name: "Marathi", native: "मराठी", flag: "🇮🇳", tier: "tier2" },
  {
    code: "gu",
    name: "Gujarati",
    native: "ગુજરાતી",
    flag: "🇮🇳",
    tier: "tier2",
    bestProvider: "gemini",
  },
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ", flag: "🇮🇳", tier: "tier2" },
  {
    code: "ml",
    name: "Malayalam",
    native: "മലയാളം",
    flag: "🇮🇳",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "pa",
    name: "Punjabi",
    native: "ਪੰਜਾਬੀ",
    flag: "🇮🇳",
    tier: "tier2",
    bestProvider: "gemini",
  },
  { code: "ne", name: "Nepali", native: "नेपाली", flag: "🇳🇵", tier: "tier2" },
  {
    code: "si",
    name: "Sinhala",
    native: "සිංහල",
    flag: "🇱🇰",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "or",
    name: "Odia",
    native: "ଓଡ଼ିଆ",
    flag: "🇮🇳",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "as",
    name: "Assamese",
    native: "অসমীয়া",
    flag: "🇮🇳",
    tier: "tier2",
    bestProvider: "gemini",
  },

  // Central Asian
  {
    code: "mn",
    name: "Mongolian",
    native: "Монгол",
    flag: "🇲🇳",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "kk",
    name: "Kazakh",
    native: "Қазақ",
    flag: "🇰🇿",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "uz",
    name: "Uzbek",
    native: "O'zbek",
    flag: "🇺🇿",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "ky",
    name: "Kyrgyz",
    native: "Кыргызча",
    flag: "🇰🇬",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "tg",
    name: "Tajik",
    native: "Тоҷикӣ",
    flag: "🇹🇯",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "tk",
    name: "Turkmen",
    native: "Türkmen",
    flag: "🇹🇲",
    tier: "tier2",
    bestProvider: "gemini",
  },

  // Caucasian
  {
    code: "ka",
    name: "Georgian",
    native: "ქართული",
    flag: "🇬🇪",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "hy",
    name: "Armenian",
    native: "Հայերdelays",
    flag: "🇦🇲",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "az",
    name: "Azerbaijani",
    native: "Azərbaycan",
    flag: "🇦🇿",
    tier: "tier2",
  },

  // Balkan & Eastern European
  { code: "sr", name: "Serbian", native: "Српски", flag: "🇷🇸", tier: "tier2" },
  {
    code: "bs",
    name: "Bosnian",
    native: "Bosanski",
    flag: "🇧🇦",
    tier: "tier2",
  },
  { code: "sq", name: "Albanian", native: "Shqip", flag: "🇦🇱", tier: "tier2" },
  {
    code: "mk",
    name: "Macedonian",
    native: "Македонски",
    flag: "🇲🇰",
    tier: "tier2",
  },
  {
    code: "be",
    name: "Belarusian",
    native: "Беларуская",
    flag: "🇧🇾",
    tier: "tier2",
  },

  // Middle Eastern - Extended
  {
    code: "ku",
    name: "Kurdish (Kurmanji)",
    native: "Kurdî",
    flag: "🇮🇶",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "ps",
    name: "Pashto",
    native: "پښتو",
    flag: "🇦🇫",
    tier: "tier2",
    bestProvider: "gemini",
  },

  // Western European - Regional
  { code: "ca", name: "Catalan", native: "Català", flag: "🇪🇸", tier: "tier2" },
  { code: "eu", name: "Basque", native: "Euskara", flag: "🇪🇸", tier: "tier2" },
  { code: "gl", name: "Galician", native: "Galego", flag: "🇪🇸", tier: "tier2" },
  {
    code: "is",
    name: "Icelandic",
    native: "Íslenska",
    flag: "🇮🇸",
    tier: "tier2",
  },
  { code: "mt", name: "Maltese", native: "Malti", flag: "🇲🇹", tier: "tier2" },
  { code: "cy", name: "Welsh", native: "Cymraeg", flag: "🏴󠁧󠁢󠁷󠁬󠁳󠁿", tier: "tier2" },
  { code: "ga", name: "Irish", native: "Gaeilge", flag: "🇮🇪", tier: "tier2" },
  {
    code: "gd",
    name: "Scottish Gaelic",
    native: "Gàidhlig",
    flag: "🏴󠁧󠁢󠁳󠁣󠁴󠁿",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "lb",
    name: "Luxembourgish",
    native: "Lëtzebuergesch",
    flag: "🇱🇺",
    tier: "tier2",
    bestProvider: "gemini",
  },

  // African - Tier 2
  {
    code: "zu",
    name: "Zulu",
    native: "isiZulu",
    flag: "🇿🇦",
    tier: "tier2",
    bestProvider: "gemini",
  },
  {
    code: "xh",
    name: "Xhosa",
    native: "isiXhosa",
    flag: "🇿🇦",
    tier: "tier2",
    bestProvider: "gemini",
  },

  // ============================================================
  // TIER 3: Experimental - Google Gemini usually best option
  // ============================================================

  // African Languages
  {
    code: "am",
    name: "Amharic",
    native: "አማርኛ",
    flag: "🇪🇹",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "ha",
    name: "Hausa",
    native: "Hausa",
    flag: "🇳🇬",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "yo",
    name: "Yoruba",
    native: "Yorùbá",
    flag: "🇳🇬",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "ig",
    name: "Igbo",
    native: "Igbo",
    flag: "🇳🇬",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "so",
    name: "Somali",
    native: "Soomaali",
    flag: "🇸🇴",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "rw",
    name: "Kinyarwanda",
    native: "Ikinyarwanda",
    flag: "🇷🇼",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "sn",
    name: "Shona",
    native: "chiShona",
    flag: "🇿🇼",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "st",
    name: "Sesotho",
    native: "Sesotho",
    flag: "🇱🇸",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "ny",
    name: "Chichewa",
    native: "Chichewa",
    flag: "🇲🇼",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "mg",
    name: "Malagasy",
    native: "Malagasy",
    flag: "🇲🇬",
    tier: "tier3",
    bestProvider: "gemini",
  },

  // Pacific Languages
  {
    code: "mi",
    name: "Maori",
    native: "Te Reo Māori",
    flag: "🇳🇿",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "haw",
    name: "Hawaiian",
    native: "ʻŌlelo Hawaiʻi",
    flag: "🇺🇸",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "sm",
    name: "Samoan",
    native: "Gagana Samoa",
    flag: "🇼🇸",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "fj",
    name: "Fijian",
    native: "Na vosa Vakaviti",
    flag: "🇫🇯",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "to",
    name: "Tongan",
    native: "Lea fakatonga",
    flag: "🇹🇴",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "ceb",
    name: "Cebuano",
    native: "Cebuano",
    flag: "🇵🇭",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "jw",
    name: "Javanese",
    native: "Basa Jawa",
    flag: "🇮🇩",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "su",
    name: "Sundanese",
    native: "Basa Sunda",
    flag: "🇮🇩",
    tier: "tier3",
    bestProvider: "gemini",
  },

  // Other Regional Languages
  {
    code: "ht",
    name: "Haitian Creole",
    native: "Kreyòl Ayisyen",
    flag: "🇭🇹",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "co",
    name: "Corsican",
    native: "Corsu",
    flag: "🇫🇷",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "fy",
    name: "Frisian",
    native: "Frysk",
    flag: "🇳🇱",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "la",
    name: "Latin",
    native: "Latina",
    flag: "🇻🇦",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "eo",
    name: "Esperanto",
    native: "Esperanto",
    flag: "🌍",
    tier: "tier3",
    bestProvider: "gemini",
  },
  {
    code: "yi",
    name: "Yiddish",
    native: "ייִדיש",
    flag: "🇮🇱",
    tier: "tier3",
    bestProvider: "gemini",
  },
];

// Helper functions
export function getLanguageByCode(code: string): Language | undefined {
  return OUTPUT_LANGUAGES.find((lang) => lang.code === code);
}

export function searchLanguages(query: string): Language[] {
  const q = query.toLowerCase().trim();
  if (!q) return OUTPUT_LANGUAGES;

  return OUTPUT_LANGUAGES.filter(
    (lang) =>
      lang.name.toLowerCase().includes(q) ||
      lang.native.toLowerCase().includes(q) ||
      lang.code.toLowerCase().includes(q),
  );
}

export function getLanguagesByTier(tier: QualityTier): Language[] {
  return OUTPUT_LANGUAGES.filter((lang) => lang.tier === tier);
}

export function getBestProviderForLanguage(code: string): AIProvider {
  const lang = getLanguageByCode(code);
  return lang?.bestProvider ?? "openai";
}

/**
 * Get languages supported by a specific AI provider
 * - OpenAI: tier1 only (~50 languages - official support)
 * - Gemini: all tiers (100+ languages - broader support)
 */
export function getLanguagesForProvider(provider: AIProvider): Language[] {
  if (provider === "openai") {
    return OUTPUT_LANGUAGES.filter((lang) => lang.tier === "tier1");
  }
  return OUTPUT_LANGUAGES;
}

/**
 * Check if a language is fully supported by the provider
 */
export function isLanguageSupportedByProvider(
  langCode: string,
  provider: AIProvider,
): boolean {
  const lang = getLanguageByCode(langCode);
  if (!lang) return false;
  if (provider === "openai") return lang.tier === "tier1";
  return true;
}

export function getLanguageQualityInfo(code: string): {
  tier: QualityTier;
  description: string;
} {
  const lang = getLanguageByCode(code);
  if (!lang) return { tier: "tier1", description: "Unknown language" };

  const descriptions: Record<QualityTier, string> = {
    tier1: "Excellent quality across all AI providers",
    tier2: "Good quality, best results with recommended provider",
    tier3: "Experimental support, Google Gemini recommended",
  };

  return { tier: lang.tier, description: descriptions[lang.tier] };
}

export const DEFAULT_OUTPUT_LANGUAGE = "en";

// Statistics
export const LANGUAGE_STATS = {
  total: OUTPUT_LANGUAGES.length,
  tier1: OUTPUT_LANGUAGES.filter((l) => l.tier === "tier1").length,
  tier2: OUTPUT_LANGUAGES.filter((l) => l.tier === "tier2").length,
  tier3: OUTPUT_LANGUAGES.filter((l) => l.tier === "tier3").length,
};
