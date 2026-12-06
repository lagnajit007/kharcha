export type BundledBrand = {
  key: string;
  displayName: string;
  domain: string;
  /** Brand tint used for the generic monogram badge. This is not a logo asset. */
  accentHex: string;
  /** Short 1-2 character monogram for the verified bundled badge. */
  monogram: string;
  category: string;
  aliases: string[];
  handles: string[];
};

/**
 * Local identity metadata and conservative matching aliases. Names and colors do not establish
 * rights to redistribute a brand's trademark artwork. Identity matching works fully offline.
 */
export const BUNDLED_BRANDS: BundledBrand[] = [
  {
    key: "swiggy",
    displayName: "Swiggy",
    domain: "swiggy.com",
    accentHex: "#FC8019",
    monogram: "SW",
    category: "Food & drinks",
    aliases: ["swiggy", "bundl technologies", "swiggy instamart", "instamart"],
    handles: ["swiggy", "swiggyupi", "instamart"],
  },
  {
    key: "zomato",
    displayName: "Zomato",
    domain: "zomato.com",
    accentHex: "#E23744",
    monogram: "Z",
    category: "Food & drinks",
    aliases: ["zomato", "zomato online", "eternal limited"],
    handles: ["zomato", "zomatoupi"],
  },
  {
    key: "blinkit",
    displayName: "Blinkit",
    domain: "blinkit.com",
    accentHex: "#F8CB46",
    monogram: "BL",
    category: "Groceries",
    aliases: ["blinkit", "grofers"],
    handles: ["blinkit", "grofers"],
  },
  {
    key: "zepto",
    displayName: "Zepto",
    domain: "zeptonow.com",
    accentHex: "#5A189A",
    monogram: "ZP",
    category: "Groceries",
    aliases: ["zepto", "kiranakart"],
    handles: ["zepto", "zeptonow"],
  },
  {
    key: "bigbasket",
    displayName: "BigBasket",
    domain: "bigbasket.com",
    accentHex: "#689F38",
    monogram: "BB",
    category: "Groceries",
    aliases: ["bigbasket", "big basket", "supermarket grocery supplies"],
    handles: ["bigbasket", "bbdaily"],
  },
  {
    key: "amazon",
    displayName: "Amazon",
    domain: "amazon.in",
    accentHex: "#FF9900",
    monogram: "a",
    category: "Shopping",
    aliases: ["amazon", "amazon pay", "amazon seller services", "amazon retail"],
    handles: ["amazon", "amazonpay", "apl"],
  },
  {
    key: "flipkart",
    displayName: "Flipkart",
    domain: "flipkart.com",
    accentHex: "#2874F0",
    monogram: "FK",
    category: "Shopping",
    aliases: ["flipkart", "flipkart internet", "flipkart payments"],
    handles: ["flipkart", "fkrt"],
  },
  {
    key: "uber",
    displayName: "Uber",
    domain: "uber.com",
    accentHex: "#111111",
    monogram: "Ub",
    category: "Transport",
    aliases: ["uber", "uber systems"],
    handles: ["uber", "uberindia"],
  },
  {
    key: "ola",
    displayName: "Ola",
    domain: "olacabs.com",
    accentHex: "#1C1C1C",
    monogram: "OL",
    category: "Transport",
    aliases: ["ola", "ola cabs", "ani technologies", "ola electric"],
    handles: ["ola", "olamoney"],
  },
  {
    key: "rapido",
    displayName: "Rapido",
    domain: "rapido.bike",
    accentHex: "#F9C935",
    monogram: "RP",
    category: "Transport",
    aliases: ["rapido", "roppen transportation"],
    handles: ["rapido"],
  },
  {
    key: "irctc",
    displayName: "IRCTC",
    domain: "irctc.co.in",
    accentHex: "#1B4F9C",
    monogram: "IR",
    category: "Transport",
    aliases: ["irctc", "indian railway catering"],
    handles: ["irctc"],
  },
  {
    key: "bookmyshow",
    displayName: "BookMyShow",
    domain: "bookmyshow.com",
    accentHex: "#D32F2F",
    monogram: "BM",
    category: "Entertainment",
    aliases: ["bookmyshow", "bigtree entertainment"],
    handles: ["bookmyshow", "bms"],
  },
  {
    key: "netflix",
    displayName: "Netflix",
    domain: "netflix.com",
    accentHex: "#E50914",
    monogram: "N",
    category: "Entertainment",
    aliases: ["netflix", "netflix entertainment"],
    handles: ["netflix"],
  },
  {
    key: "spotify",
    displayName: "Spotify",
    domain: "spotify.com",
    accentHex: "#1DB954",
    monogram: "SP",
    category: "Entertainment",
    aliases: ["spotify"],
    handles: ["spotify"],
  },
  {
    key: "youtube",
    displayName: "YouTube",
    domain: "youtube.com",
    accentHex: "#FF0000",
    monogram: "YT",
    category: "Entertainment",
    aliases: ["youtube", "youtube premium"],
    handles: ["youtube"],
  },
  {
    key: "google",
    displayName: "Google",
    domain: "google.com",
    accentHex: "#4285F4",
    monogram: "G",
    category: "Bills & recharge",
    aliases: ["google", "google play", "google cloud", "google one"],
    handles: ["googleplay", "google"],
  },
  {
    key: "apple",
    displayName: "Apple",
    domain: "apple.com",
    accentHex: "#1D1D1F",
    monogram: "AP",
    category: "Shopping",
    aliases: ["apple", "apple media services", "apple store"],
    handles: ["apple"],
  },
  {
    key: "airtel",
    displayName: "Airtel",
    domain: "airtel.in",
    accentHex: "#E40000",
    monogram: "Ai",
    category: "Bills & recharge",
    aliases: ["airtel", "bharti airtel", "airtel payments"],
    handles: ["airtel", "myairtel"],
  },
  {
    key: "jio",
    displayName: "Jio",
    domain: "jio.com",
    accentHex: "#0A2885",
    monogram: "Jio",
    category: "Bills & recharge",
    aliases: ["jio", "reliance jio", "jiomart", "jiofiber"],
    handles: ["jio", "jiopay", "jiomart"],
  },
  {
    key: "dmart",
    displayName: "DMart",
    domain: "dmartindia.com",
    accentHex: "#007A33",
    monogram: "DM",
    category: "Groceries",
    aliases: ["dmart", "d mart", "avenue supermarts"],
    handles: ["dmart"],
  },
  {
    key: "starbucks",
    displayName: "Starbucks",
    domain: "starbucks.in",
    accentHex: "#00704A",
    monogram: "SB",
    category: "Food & drinks",
    aliases: ["starbucks", "tata starbucks"],
    handles: ["starbucks"],
  },
  {
    key: "dominos",
    displayName: "Domino's",
    domain: "dominos.co.in",
    accentHex: "#006491",
    monogram: "DP",
    category: "Food & drinks",
    aliases: ["dominos", "domino's", "jubilant foodworks"],
    handles: ["dominos"],
  },
  {
    key: "apollo",
    displayName: "Apollo Pharmacy",
    domain: "apollopharmacy.in",
    accentHex: "#006D77",
    monogram: "AP",
    category: "Health",
    aliases: ["apollo", "apollo pharmacy", "apollo hospitals"],
    handles: ["apollo", "apollopharmacy"],
  },
  {
    key: "1mg",
    displayName: "Tata 1mg",
    domain: "1mg.com",
    accentHex: "#FF6F61",
    monogram: "1mg",
    category: "Health",
    aliases: ["1mg", "tata 1mg"],
    handles: ["1mg", "tata1mg"],
  },
  {
    key: "myntra",
    displayName: "Myntra",
    domain: "myntra.com",
    accentHex: "#FF3F6C",
    monogram: "MY",
    category: "Shopping",
    aliases: ["myntra", "myntra designs"],
    handles: ["myntra"],
  },
  {
    key: "nykaa",
    displayName: "Nykaa",
    domain: "nykaa.com",
    accentHex: "#FC2779",
    monogram: "NY",
    category: "Shopping",
    aliases: ["nykaa", "fsn e commerce"],
    handles: ["nykaa"],
  },
  {
    key: "lenskart",
    displayName: "Lenskart",
    domain: "lenskart.com",
    accentHex: "#000042",
    monogram: "LK",
    category: "Shopping",
    aliases: ["lenskart", "lenskart solutions"],
    handles: ["lenskart"],
  },
  {
    key: "decathlon",
    displayName: "Decathlon",
    domain: "decathlon.in",
    accentHex: "#0082C3",
    monogram: "DC",
    category: "Shopping",
    aliases: ["decathlon", "decathlon sports"],
    handles: ["decathlon"],
  },
  {
    key: "makemytrip",
    displayName: "MakeMyTrip",
    domain: "makemytrip.com",
    accentHex: "#D32F2F",
    monogram: "MM",
    category: "Transport",
    aliases: ["makemytrip", "make my trip"],
    handles: ["makemytrip", "mmt"],
  },
  {
    key: "cred",
    displayName: "CRED",
    domain: "cred.club",
    accentHex: "#1C1C1C",
    monogram: "CR",
    category: "Bills & recharge",
    aliases: ["cred", "dreamplug"],
    handles: ["cred", "cred.club"],
  },
  {
    key: "snapmint",
    displayName: "Snapmint",
    domain: "snapmint.com",
    accentHex: "#00B386",
    monogram: "SM",
    category: "Shopping",
    aliases: ["snapmint", "snapmint finance", "snapmint financial", "snapmint financi"],
    handles: ["snapmint"],
  },
];

const BY_KEY = new Map<string, BundledBrand>();
const BY_ALIAS = new Map<string, BundledBrand>();
const BY_HANDLE = new Map<string, BundledBrand>();

for (const brand of BUNDLED_BRANDS) {
  BY_KEY.set(brand.key, brand);
  for (const a of brand.aliases) BY_ALIAS.set(a.toLowerCase(), brand);
  for (const h of brand.handles) BY_HANDLE.set(h.toLowerCase(), brand);
}

export function getBundledBrand(key: string | null | undefined): BundledBrand | null {
  if (!key) return null;
  return BY_KEY.get(key) ?? null;
}

export function matchBundledBrand(canonicalKey: string, vpaBrandSlug: string | null): BundledBrand | null {
  if (vpaBrandSlug) {
    const byHandle = BY_HANDLE.get(vpaBrandSlug.toLowerCase());
    if (byHandle) return byHandle;
  }
  const lower = canonicalKey.toLowerCase();
  const exact = BY_ALIAS.get(lower);
  if (exact && !(AMBIGUOUS_SINGLE_WORDS.has(lower) && !vpaBrandSlug)) return exact;
  // Bank-truncated merchant names are accepted only as a prefix of a configured multi-word alias.
  // Never search arbitrary words inside a person or merchant name for a brand token.
  if (lower.length >= 7) {
    for (const [alias, brand] of BY_ALIAS) {
      if (alias.length > lower.length && alias.startsWith(lower) && alias.includes(" ")) return brand;
    }
  }
  return null;
}

// Names that are also common personal names or generic organizations need a corroborating brand VPA.
const AMBIGUOUS_SINGLE_WORDS = new Set(["ola", "apple", "google", "apollo"]);
