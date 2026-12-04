// COPIED VERBATIM from the website (frontend next/src/app/_containers/
// AITemplates/templateSearch.ts, 39fc7325e) so the app answers a search
// exactly like appsketch.ai/templates. Keep the two in step: change it there,
// copy it here. The app adapts its templates in containers/Home/Studio/
// use-studio.ts.
/* eslint-disable */
// The gallery's search: what a query means, which templates answer it, in
// what order, and what to show beside them.
//
// Pure — no React, no fetching — and it imports nothing from AITemplates.tsx
// (that would pull the page's fonts and stylesheet into anything importing
// this). It ranks the WHOLE catalogue, not a page of it: the page loads every
// published app and every layout once, the first time somebody searches
// (about 240 rows), and every keystroke after that is answered here without
// a round trip.
//
// Three ideas:
//  - INTENTS turn a word into the kinds of business it means: "ecommerce",
//    "online store" or "d2c" mean every shop category; "cab" means Cabs &
//    Rentals. The category names are the live ones (TenantCategory and
//    LayoutCategory share them; see the backend's templates_recategorize).
//  - Words are compared loosely: case, spaces, hyphens, accents, plurals and
//    one or two typos ("resturant") do not matter.
//  - A template's name and tags count for more than its category, and its
//    description for least; a template matching every word beats one
//    matching some.

export type Searchable = {
    id: number;
    name: string;
    category?: string;
    // A layout from a backend before `categories` was served has none.
    categories?: string[];
    description?: string;
    tags?: string[];
    featured?: boolean;
    likes?: number;
    views?: number;
    kind?: "code";
    app_type?: string;
    cardKey?: string;
    ecosystem?: unknown;
};

// ── words ──────────────────────────────────────────────────────────────────

// Lowercase, accents off, "&" a word, anything else not a letter or digit a
// space. "E-Commerce", "e commerce" and "ecommerce" become comparable.
export const norm = (s: string) =>
    (s || "")
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/&/g, " and ")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();

const compact = (s: string) => norm(s).replace(/ /g, "");

// Words that say nothing about which template is meant.
const STOP = new Set([
    "a", "an", "and", "the", "for", "of", "to", "in", "on", "with", "my", "our", "your",
    "me", "i", "we", "best", "good", "nice", "top", "new", "modern", "premium", "elegant",
    "template", "templates", "theme", "themes", "website", "websites", "site", "sites",
    "web", "page", "pages", "design", "designs", "layout", "layouts", "like", "similar",
    "business", "company", "brand", "need", "want", "build", "make", "create", "show",
    "app", "apps", "application",
]);

// "stores" → "store", "categories" → "category", "dresses" → "dress".
export const singular = (w: string) => {
    if (w.length <= 3) return w;
    if (w.endsWith("ies") && w.length > 4) return w.slice(0, -3) + "y";
    if (/(ss|us|is)$/.test(w)) return w;
    if (/(ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
    if (w.endsWith("s")) return w.slice(0, -1);
    return w;
};

// Edit distance (a swapped pair of letters counts as one edit, so
// "furnitrue" is one from "furniture"), given up on once it passes `max`.
export const editDistance = (a: string, b: string, max = 2): number => {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let before: number[] = [];
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const cur = [i];
        let best = i;
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                cur[j] = Math.min(cur[j], before[j - 2] + 1);
            }
            if (cur[j] < best) best = cur[j];
        }
        if (best > max) return max + 1;
        before = prev;
        prev = cur;
    }
    return prev[b.length];
};

// How many typos a word of this length may carry and still count. Against
// a template's own words a five-letter word gets none ("store" is one letter
// from "stone"); against the curated vocabulary of INTENTS it may have one.
const allowance = (w: string, loose: boolean) =>
    w.length >= 9 ? 2 : w.length >= 6 ? 1 : loose && w.length >= 5 ? 1 : 0;

// How well one query word matches one word of a template: 1 the same word
// (or its plural), 0.8 the start of it ("furn" → "furniture"), 0.6 within the
// typo allowance, 0 not at all. `typing` is the word still being typed: it
// matches the start of a word from two letters ("po" → "portfolio"), worth
// less the shorter it is, so whole words still rank first.
export const wordMatch = (q: string, w: string, loose = false, typing = false): number => {
    if (!q || !w) return 0;
    if (q === w || singular(q) === singular(w)) return 1;
    // Otherwise only from four letters: "car" must not find "cards" and "carousel".
    if (q.length >= 4 && w.startsWith(q)) return 0.8;
    if (typing && q.length >= 2 && w.startsWith(q)) return q.length === 2 ? 0.5 : 0.7;
    const allowed = allowance(q, loose);
    if (allowed && Math.abs(q.length - w.length) <= allowed && editDistance(q, w, allowed) <= allowed) return 0.6;
    return 0;
};

// ── what words mean ──────────────────────────────────────────────────────────

// Category names as they are on the server (TenantCategory = LayoutCategory).
const C = {
    fashion: "Fashion & Apparel",
    jewellery: "Jewelry & Luxury Goods",
    electronics: "Electronics & Gadgets",
    beauty: "Beauty & Cosmetics",
    furniture: "Home & Furniture",
    homestays: "Resorts and homestays",
    grocery: "Food & Grocery",
    restaurants: "Restaurants & Cafes",
    realEstate: "Real Estate",
    sports: "Sports & Fitness",
    events: "Entertainment & Events",
    art: "Art & Craft",
    health: "Healthcare",
    logistics: "Logistics",
    flowers: "Flowers & Gifts",
    security: "Security & Smart Home",
    construction: "Construction & Industrial",
    pets: "Pets & Aquatics",
    resorts: "Resorts",
    travel: "Travel & Tourism",
    salon: "Salon & Spa",
    tattoo: "Tattoo & Piercing",
    agency: "Agency & Studio",
    finance: "Finance & Consulting",
    saas: "SaaS & Technology",
    automotive: "Automotive",
    cabs: "Cabs & Rentals",
    homeServices: "Home Services",
    education: "Ed-Tech",
} as const;

// Every category that sells things online.
const SHOPS = [
    C.fashion, C.jewellery, C.electronics, C.beauty, C.furniture, C.grocery, C.flowers,
    C.pets, C.security, C.art, C.construction, C.sports,
];

export type Intent = {
    // What the visitor is told the search was read as ("Ecommerce").
    label: string;
    // The words and phrases that mean it. Phrases are matched with their
    // spaces taken out, so "online store" is also "onlinestore".
    words: string[];
    categories: string[];
    // Tags (and words in a name) that mark a template as one of these.
    tags: string[];
    // Only a phone app answers it ("mobile app").
    mobile?: boolean;
};

export const INTENTS: Intent[] = [
    {
        label: "Ecommerce",
        words: [
            "ecommerce", "e commerce", "ecom", "online store", "online shop", "webstore", "web store",
            "shop", "store", "shopping", "retail", "d2c", "dtc", "direct to consumer", "sell online",
            "selling", "sell", "catalog", "catalogue", "cart", "checkout", "storefront", "merch",
            "dropshipping", "shopify", "woocommerce", "products",
        ],
        categories: SHOPS,
        tags: ["ecommerce", "marketplace", "store", "shop", "retail"],
    },
    {
        label: "Marketplace",
        words: ["marketplace", "multi vendor", "multivendor", "aggregator", "super app", "ecosystem"],
        categories: [],
        tags: ["marketplace", "ecosystem"],
    },
    {
        label: "Fashion",
        words: [
            "fashion", "clothing", "clothes", "apparel", "garment", "boutique", "wear", "streetwear",
            "menswear", "womenswear", "kidswear", "babywear", "ethnic", "saree", "sari", "lehenga",
            "kurta", "tshirt", "t shirt", "tee", "denim", "jeans", "dress", "outfit", "tailoring",
            "bag", "handbag", "leather", "eyewear", "sunglasses", "glasses", "optical", "spectacles",
            "shoe", "footwear", "sneaker", "knitwear", "swimwear", "lingerie", "activewear",
        ],
        categories: [C.fashion],
        tags: ["fashion", "apparel", "clothing", "eyewear", "shoes", "footwear", "saree"],
    },
    {
        label: "Jewellery & watches",
        words: ["jewellery", "jewelry", "jewel", "gold", "diamond", "silver", "ring", "necklace", "watch", "bridal"],
        categories: [C.jewellery],
        tags: ["jewellery", "jewelry", "luxury", "watches"],
    },
    {
        label: "Electronics",
        words: ["electronics", "electronic", "gadget", "phone", "smartphone", "headphone", "earphone", "audio", "speaker", "laptop", "computer", "appliance", "tech store"],
        categories: [C.electronics],
        tags: ["electronics", "smartphones", "headphones"],
    },
    {
        label: "Beauty",
        words: ["beauty", "cosmetic", "makeup", "make up", "skincare", "skin care", "haircare", "perfume", "fragrance", "lipstick", "personal care", "fmcg"],
        categories: [C.beauty, C.salon],
        tags: ["beauty", "skincare", "cosmetics"],
    },
    {
        label: "Salon & spa",
        words: ["salon", "spa", "parlour", "parlor", "grooming", "barber", "barbershop", "massage", "nail", "hair", "wellness"],
        categories: [C.salon, C.beauty],
        tags: ["salon", "spa", "booking"],
    },
    {
        label: "Furniture & decor",
        words: ["furniture", "decor", "home decor", "interior", "interiors", "lighting", "light", "lamp", "sofa", "bed", "bath", "kitchenware", "homeware", "furnishing"],
        categories: [C.furniture],
        tags: ["furniture", "home decor", "interior design", "lighting"],
    },
    {
        label: "Grocery",
        words: [
            "grocery", "groceries", "supermarket", "supermart", "kirana", "quick commerce", "qcommerce",
            "instamart", "blinkit", "dairy", "milk", "bakery", "bakeries", "spice", "dry fruit",
            "organic", "fruit", "vegetable", "meat", "tiffin", "meal kit", "subscription",
        ],
        categories: [C.grocery],
        tags: ["grocery", "food"],
    },
    {
        label: "Restaurants & food",
        words: [
            "food", "restaurant", "restro", "resto", "cafe", "coffee", "cloud kitchen", "kitchen",
            "food delivery", "delivery app", "dine", "dining", "menu", "pizza", "pizzeria", "burger",
            "dessert", "ice cream", "sushi", "biryani", "bar", "pub", "bistro", "takeaway", "swiggy",
            "zomato", "catering", "eatery", "diner", "chinese", "indian", "thai",
        ],
        categories: [C.restaurants, C.grocery],
        tags: ["restaurant", "food delivery", "food"],
    },
    {
        label: "Real estate",
        words: ["real estate", "realestate", "realty", "realtor", "property", "properties", "home", "homes", "house", "apartment", "flat", "villa", "plot", "builder", "developer", "broker", "listing", "rent", "residence"],
        categories: [C.realEstate],
        tags: ["real estate", "listings"],
    },
    {
        label: "Fitness & sports",
        words: ["fitness", "gym", "sport", "yoga", "workout", "athletic", "running", "trainer", "crossfit", "academy"],
        categories: [C.sports],
        tags: ["fitness", "gym", "sports"],
    },
    {
        label: "Events & entertainment",
        words: ["event", "events", "wedding", "party", "entertainment", "movie", "film", "streaming", "ott", "music", "festival", "concert", "ticket", "news", "media", "magazine", "planner", "birthday"],
        categories: [C.events],
        tags: ["events", "media", "music", "festival"],
    },
    {
        label: "Art & craft",
        words: ["art", "artist", "craft", "handmade", "stationery", "stationary", "painting", "gallery", "photography", "photographer"],
        categories: [C.art],
        tags: ["art", "craft", "stationery"],
    },
    {
        label: "Healthcare",
        words: ["health", "healthcare", "doctor", "clinic", "hospital", "pharmacy", "chemist", "medical", "medicine", "dental", "dentist", "physio", "diagnostic", "lab", "nutrition", "therapy"],
        categories: [C.health],
        tags: ["health", "healthcare"],
    },
    {
        label: "Logistics",
        words: ["logistics", "courier", "parcel", "freight", "shipping", "cargo", "transport", "warehouse", "packers", "movers"],
        categories: [C.logistics],
        tags: ["logistics", "courier"],
    },
    {
        label: "Flowers & gifts",
        words: ["flower", "florist", "gift", "gifting", "bouquet", "plant", "nursery", "hamper", "cake"],
        categories: [C.flowers],
        tags: ["flowers", "gifts", "plants"],
    },
    {
        label: "Security & smart home",
        words: ["security", "cctv", "camera", "smart home", "alarm", "lock", "doorbell", "surveillance"],
        categories: [C.security],
        tags: ["smart home", "security"],
    },
    {
        label: "Construction & industrial",
        words: ["construction", "cement", "building material", "industrial", "solar", "hardware", "steel", "tiles", "manufacturer", "factory", "b2b supply"],
        categories: [C.construction],
        tags: ["industrial", "construction"],
    },
    {
        label: "Pets",
        words: ["pet", "pets", "dog", "cat", "puppy", "aquarium", "fish", "aquatic", "vet", "veterinary", "pet food"],
        categories: [C.pets],
        tags: ["pets"],
    },
    {
        label: "Hotels & resorts",
        words: ["hotel", "resort", "homestay", "home stay", "stay", "villa booking", "hostel", "bnb", "airbnb", "lodge", "room booking", "retreat"],
        categories: [C.resorts, C.homestays, C.travel],
        tags: ["hotel", "resort", "booking"],
    },
    {
        label: "Travel",
        words: ["travel", "tour", "tourism", "trip", "holiday", "vacation", "flight", "travel agency", "tour operator", "itinerary"],
        categories: [C.travel, C.resorts],
        tags: ["travel", "booking"],
    },
    {
        label: "Tattoo & piercing",
        words: ["tattoo", "piercing", "ink studio"],
        categories: [C.tattoo],
        tags: ["tattoo", "studio"],
    },
    {
        label: "Agency & portfolio",
        words: ["agency", "studio", "portfolio", "creative", "design studio", "architect", "architecture", "freelancer", "personal", "resume", "cv", "designer", "developer portfolio", "marketing agency"],
        categories: [C.agency, C.art],
        tags: ["agency", "portfolio", "studio"],
    },
    {
        label: "Finance & consulting",
        words: ["finance", "financial", "consulting", "consultant", "consultancy", "advisory", "accounting", "accountant", "ca", "tax", "legal", "law", "lawyer", "insurance", "fintech", "bank", "investment", "cfo"],
        categories: [C.finance],
        tags: ["consulting", "finance"],
    },
    {
        label: "SaaS & technology",
        words: ["saas", "software", "startup", "tech", "technology", "crm", "ai", "dashboard", "b2b", "tool", "platform", "productivity", "erp", "project management"],
        categories: [C.saas],
        tags: ["saas", "startup", "crm"],
    },
    {
        label: "Automotive",
        words: ["automotive", "car", "cars", "dealership", "dealer", "showroom", "bike", "motorcycle", "garage", "service centre", "ev"],
        categories: [C.automotive, C.cabs],
        tags: ["automotive", "showroom"],
    },
    {
        label: "Cabs & rentals",
        words: [
            "taxi", "cab", "cabs", "ride", "rides", "ride hailing", "uber", "ola", "rapido", "rental",
            "rentals", "car rental", "self drive", "bus", "bus ticket", "airport transfer", "chauffeur",
            "mobility", "driver", "auto rickshaw", "shuttle",
        ],
        categories: [C.cabs],
        tags: ["mobility", "rides"],
    },
    {
        label: "Home services",
        words: ["home service", "home services", "cleaning", "cleaner", "plumber", "electrician", "repair", "handyman", "urban company", "maid", "pest control", "carpenter", "laundry", "at home"],
        categories: [C.homeServices],
        tags: ["home services"],
    },
    {
        label: "Education",
        words: ["education", "edtech", "ed tech", "school", "coaching", "lms", "course", "courses", "tutor", "tuition", "college", "university", "learning", "elearning", "institute", "training", "teacher"],
        categories: [C.education],
        tags: ["education", "academy", "course"],
    },
    {
        label: "Booking",
        words: ["booking", "appointment", "reservation", "schedule", "slot"],
        categories: [],
        tags: ["booking"],
    },
    {
        label: "Mobile apps",
        // Not "app" alone: everyone asks for a "taxi app" and means the taxi.
        words: ["mobile", "mobile app", "android", "ios", "iphone", "phone app"],
        categories: [],
        tags: ["mobile"],
        mobile: true,
    },
];

// Kinds of business next to each other, for "related templates". A
// category's neighbours are the others in any group it is in.
const NEIGHBOURS: string[][] = [
    [C.fashion, C.jewellery, C.beauty, C.sports],
    [C.furniture, C.realEstate, C.construction, C.security, C.homeServices],
    [C.grocery, C.restaurants, C.flowers],
    [C.resorts, C.homestays, C.travel, C.cabs],
    [C.cabs, C.logistics, C.automotive],
    [C.beauty, C.salon, C.tattoo],
    [C.health, C.sports, C.salon],
    [C.agency, C.art, C.events],
    [C.saas, C.finance, C.education],
    [C.electronics, C.security, C.saas],
    [C.pets, C.flowers],
];

const catKey = (name: string) => compact(name);

// Every word and phrase of every intent, ready to compare.
const VOCAB: { key: string; spaced: string; intent: Intent; phrase: boolean }[] = INTENTS.flatMap((intent) =>
    intent.words.map((w) => ({ key: compact(w), spaced: norm(w), intent, phrase: norm(w).includes(" ") }))
);

export type Reading = {
    // The query's own words, less the ones that mean nothing.
    words: string[];
    // What the query was read as. A word can mean more than one.
    intents: Intent[];
    // The words that were read as an intent: "resturant" → "restaurant".
    corrected: Record<string, string>;
    // The last word, still being typed: it may be the start of a word.
    typing?: string;
};

// What a query means.
export const readQuery = (query: string): Reading => {
    const n = norm(query);
    const words: string[] = [];
    const intents = new Set<Intent>();
    const corrected: Record<string, string> = {};
    if (!n) return { words, intents: [], corrected };

    let rest = ` ${n} `;
    // Phrases first ("online store", "real estate", "e commerce"), longest
    // first, so their words are not read again one by one.
    const phrases = VOCAB.filter((v) => v.phrase).sort((a, b) => b.key.length - a.key.length);
    for (const p of phrases) {
        const asWords = ` ${p.spaced} `;
        if (rest.includes(asWords)) {
            intents.add(p.intent);
            words.push(p.key);
            rest = rest.replace(asWords, " ");
        }
    }
    for (const raw of rest.split(" ").filter(Boolean)) {
        if (STOP.has(raw)) continue;
        words.push(raw);
        let best: { score: number; key: string; intent: Intent }[] = [];
        for (const v of VOCAB) {
            const s = wordMatch(raw, v.key, true);
            // A prefix is not a meaning: "cart" must not mean "cartoon".
            if (s === 1 || s === 0.6) {
                if (!best.length || s > best[0].score) best = [{ score: s, key: v.spaced, intent: v.intent }];
                else if (s === best[0].score) best.push({ score: s, key: v.spaced, intent: v.intent });
            }
        }
        for (const b of best) {
            intents.add(b.intent);
            if (b.score < 1) corrected[raw] = b.key;
        }
    }
    // The whole query squashed together: "e-com merce", "real-estate".
    const whole = compact(query);
    for (const v of VOCAB) if (v.key.length >= 6 && v.key === whole) intents.add(v.intent);
    const last = n.split(" ").pop();
    const typing = last && words.includes(last) ? last : undefined;
    return { words: [...new Set(words)], intents: [...intents], corrected, typing };
};

// ── scoring ──────────────────────────────────────────────────────────────────

const categoriesOf = (t: Searchable) =>
    [t.category, ...(t.categories ?? [])].filter(Boolean).map((c) => catKey(c as string));

const tokens = (s: string | undefined) => norm(s || "").split(" ").filter(Boolean);

// Where a word is found in a template, and what finding it there is worth.
const FIELD_WEIGHT = { name: 10, tags: 8, category: 7, description: 3 } as const;

type Fields = { name: string[]; tags: string[]; tagKeys: string[]; category: string[]; description: string[] };

const fieldsOf = (t: Searchable): Fields => ({
    name: tokens(t.name),
    tags: (t.tags ?? []).flatMap(tokens),
    tagKeys: (t.tags ?? []).map(compact),
    category: [t.category, ...(t.categories ?? [])].flatMap((c) => tokens(c)),
    description: tokens(t.description),
});

const bestIn = (word: string, list: string[], typing = false) => {
    let best = 0;
    for (const w of list) {
        const s = wordMatch(word, w, false, typing);
        if (s > best) best = s;
        if (best === 1) break;
    }
    return best;
};

export type Scored<T> = { item: T; score: number };

// How well a template answers a reading: 0 not at all.
export const scoreTemplate = (t: Searchable, reading: Reading): number => {
    if (!reading.words.length && !reading.intents.length) return 0;
    const f = fieldsOf(t);
    const cats = categoriesOf(t);
    let total = 0;
    let matched = 0;
    for (const word of reading.words) {
        let best = 0;
        // A phrase from the vocabulary arrives squashed ("onlinestore"):
        // compare it with the squashed name and tags as well.
        const nameKey = compact(t.name);
        if (word.length >= 6 && nameKey.includes(word)) best = FIELD_WEIGHT.name;
        if (f.tagKeys.includes(word)) best = Math.max(best, FIELD_WEIGHT.tags);
        for (const field of ["name", "tags", "category", "description"] as const) {
            // Words of two letters only count whole (or as the start of a
            // word while typed), and never in a description.
            if (word.length < 3 && field === "description") continue;
            // The start of a word while typed: not in a description either,
            // where "por" would find every "portable" and "support".
            const typing = word === reading.typing && field !== "description";
            const s = bestIn(word, f[field], typing);
            if (word.length < 3 && s < 1 && !typing) continue;
            best = Math.max(best, s * FIELD_WEIGHT[field]);
        }
        if (best > 0) matched++;
        total += best;
    }
    let intentHits = 0;
    let mobileBonus = 0;
    for (const intent of reading.intents) {
        let hit = 0;
        // "mobile" narrows a search rather than widening it: a bonus for a
        // phone app that already answers the rest of the query.
        if (intent.mobile && (reading.words.length > 1 || reading.intents.length > 1)) {
            if (t.kind === "code" && t.app_type === "mobile") mobileBonus = 8;
            intentHits++;
            continue;
        }
        if (intent.categories.some((c) => cats.includes(catKey(c)))) {
            // The first category an intent names is what it most means.
            hit = cats.includes(catKey(intent.categories[0])) ? 7 : 5;
        }
        if (intent.tags.some((tag) => f.tagKeys.includes(compact(tag)))) hit += 5;
        if (intent.mobile && t.kind === "code" && t.app_type === "mobile") hit += 8;
        if (hit) intentHits++;
        total += hit;
    }
    if (!total) return 0;
    total += mobileBonus;
    // Every word found, or every meaning met: ahead of a partial match.
    const words = reading.words.length;
    if (words > 1 && matched === words) total += 6;
    if (reading.intents.length > 1 && intentHits === reading.intents.length) total += 4;
    // Nothing but a weak description hit on a long query is noise.
    if (words > 1 && matched === 1 && intentHits === 0 && total < 6) return 0;
    return total;
};

// Popularity, for breaking ties and for "popular templates".
export const popularity = (t: Searchable) =>
    (t.featured ? 1_000_000 : 0) + (t.likes ?? 0) * 3 + (t.views ?? 0) / 10 + (t.kind === "code" ? 50_000 : 0);

// The templates that answer `query`, best first.
export const searchTemplates = <T extends Searchable>(items: T[], query: string): Scored<T>[] => {
    const reading = readQuery(query);
    const out: Scored<T>[] = [];
    for (const item of items) {
        const score = scoreTemplate(item, reading);
        if (score > 0) out.push({ item, score });
    }
    return out.sort((a, b) => b.score - a.score || popularity(b.item) - popularity(a.item));
};

// ── related ──────────────────────────────────────────────────────────────────

const keyOf = (t: Searchable) => t.cardKey ?? `layout-${t.id}`;

// Templates like the ones on show: the same categories first, then their
// neighbours, then any sharing a tag — none already on show, most popular
// first. `basis` is what is on show; `intents` what a search was read as.
export const relatedTemplates = <T extends Searchable>(
    all: T[],
    basis: T[],
    { intents = [], limit = 10, exclude = [] }: { intents?: Intent[]; limit?: number; exclude?: string[] } = {}
): T[] => {
    const shown = new Set([...basis.map(keyOf), ...exclude]);
    const same = new Map<string, number>();
    const bump = (c: string, n: number) => same.set(catKey(c), Math.max(same.get(catKey(c)) ?? 0, n));
    // The best few results say what was looked for; the long tail of a
    // broad search does not.
    for (const t of basis.slice(0, 12)) for (const c of [t.category, ...(t.categories ?? [])]) if (c) bump(c, 3);
    for (const i of intents) i.categories.forEach((c, at) => bump(c, at === 0 ? 3 : 2));
    // neighbours of everything so far
    for (const [c, n] of [...same]) {
        if (n < 3) continue;
        for (const group of NEIGHBOURS) {
            if (!group.some((g) => catKey(g) === c)) continue;
            for (const g of group) if (!same.has(catKey(g))) same.set(catKey(g), 1);
        }
    }
    const tags = new Set<string>();
    for (const t of basis.slice(0, 8)) for (const tag of t.tags ?? []) tags.add(compact(tag));
    for (const i of intents) for (const tag of i.tags) tags.add(compact(tag));
    ["featured", "new", "trending", "mobile", "ecosystem"].forEach((t) => tags.delete(t));

    const scored: Scored<T>[] = [];
    for (const t of all) {
        if (shown.has(keyOf(t))) continue;
        let s = 0;
        for (const c of categoriesOf(t)) s = Math.max(s, (same.get(c) ?? 0) * 10);
        const shared = (t.tags ?? []).filter((tag) => tags.has(compact(tag))).length;
        s += Math.min(shared, 3) * 4;
        // A neighbouring category, or two tags in common: one shared tag
        // ("ecommerce") is not a likeness.
        if (s >= 8) scored.push({ item: t, score: s });
    }
    scored.sort((a, b) => b.score - a.score || popularity(b.item) - popularity(a.item));
    return scored.slice(0, limit).map((s) => s.item);
};

// The results a search is really about: those scoring at least half of the
// best. A broad word also finds a weak tail ("watch" is in a streaming
// site's description), and related templates should not follow the tail.
export const coreOf = <T>(scored: Scored<T>[]): T[] => {
    const top = scored[0]?.score ?? 0;
    return scored.filter((s) => s.score >= top / 2).map((s) => s.item);
};

// The most popular templates, for an empty page.
export const popularTemplates = <T extends Searchable>(all: T[], limit = 10, exclude: string[] = []): T[] => {
    const skip = new Set(exclude);
    return [...all].filter((t) => !skip.has(keyOf(t))).sort((a, b) => popularity(b) - popularity(a)).slice(0, limit);
};

// What to offer when a search finds nothing: the categories the query is
// nearest to (by meaning, then by spelling), and searches known to work.
export const SUGGESTED_SEARCHES = ["ecommerce", "restaurant", "fashion", "real estate", "salon", "cab booking", "portfolio", "grocery"];

export const nearestCategories = (query: string, categoryNames: string[], limit = 4): string[] => {
    const reading = readQuery(query);
    const names = new Map(categoryNames.map((n) => [catKey(n), n]));
    const out: string[] = [];
    const add = (c: string) => {
        const name = names.get(catKey(c));
        if (name && !out.includes(name)) out.push(name);
    };
    for (const i of reading.intents) i.categories.forEach(add);
    if (out.length < limit) {
        // by spelling: any word of the query close to any word of a name
        const words = reading.words;
        const ranked = categoryNames
            .map((n) => {
                const ws = tokens(n);
                let best = 0;
                for (const w of words) best = Math.max(best, bestIn(w, ws));
                return { n, best };
            })
            .filter((x) => x.best > 0)
            .sort((a, b) => b.best - a.best);
        ranked.forEach((x) => add(x.n));
    }
    return out.slice(0, limit);
};

// Whether a template belongs to a category, by name.
export const inCategory = (t: Searchable, name: string) => categoriesOf(t).includes(catKey(name));
