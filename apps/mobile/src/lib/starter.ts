/** Starter categories and items (PRD v2 A7). Users can rename, merge or archive any of them. */

export type StarterCategory = { name: string; icon: string; colour: string };

/** `icon` is a lucide icon name; `colour` is a theme token name, never a raw colour. */
export const STARTER_CATEGORIES: StarterCategory[] = [
  { name: "Food & drinks", icon: "coffee", colour: "amber" },
  { name: "Groceries", icon: "shopping-basket", colour: "green" },
  { name: "Transport", icon: "bus", colour: "sky" },
  { name: "Habits", icon: "flame", colour: "rose" },
  { name: "Bills & recharge", icon: "receipt", colour: "violet" },
  { name: "Health", icon: "heart-pulse", colour: "teal" },
  { name: "Shopping", icon: "shopping-bag", colour: "orchid" },
  { name: "Entertainment", icon: "clapperboard", colour: "orange" },
  { name: "Housing", icon: "house", colour: "slate" },
  { name: "Other", icon: "shapes", colour: "slate" },
];

export const FALLBACK_CATEGORY = "Other";

export const STARTER_ITEMS: { name: string; category: string; unit?: string }[] = [
  { name: "Milk", category: "Groceries", unit: "500 ml" },
  { name: "Bread & eggs", category: "Groceries" },
  { name: "Vegetables", category: "Groceries" },
  { name: "Fruits", category: "Groceries" },
  { name: "Groceries", category: "Groceries" },
  { name: "Water", category: "Groceries" },
  { name: "Chai", category: "Food & drinks", unit: "cup" },
  { name: "Coffee", category: "Food & drinks" },
  { name: "Snacks", category: "Food & drinks" },
  { name: "Lunch", category: "Food & drinks" },
  { name: "Dinner", category: "Food & drinks" },
  { name: "Eating out", category: "Food & drinks" },
  { name: "Food delivery", category: "Food & drinks" },
  { name: "Cigarettes", category: "Habits", unit: "pack" },
  { name: "Paan", category: "Habits" },
  { name: "Metro", category: "Transport" },
  { name: "Auto / cab", category: "Transport" },
  { name: "Bus", category: "Transport" },
  { name: "Fuel", category: "Transport", unit: "litre" },
  { name: "Parking", category: "Transport" },
  { name: "Mobile recharge", category: "Bills & recharge" },
  { name: "Electricity", category: "Bills & recharge" },
  { name: "Internet", category: "Bills & recharge" },
  { name: "Rent", category: "Housing" },
  { name: "Laundry", category: "Housing" },
  { name: "Medicines", category: "Health" },
  { name: "Gym", category: "Health" },
  { name: "Movies", category: "Entertainment" },
  { name: "Stationery", category: "Shopping" },
  { name: "Delivery fee", category: "Other" },
  { name: "Tip", category: "Other" },
];

/** UPI apps a payment can come from. "cash" covers non-UPI payments (edge case 26). */
export const UPI_APPS = [
  { value: "gpay", label: "GPay" },
  { value: "phonepe", label: "PhonePe" },
  { value: "paytm", label: "Paytm" },
  { value: "navi", label: "Navi" },
  { value: "bhim", label: "BHIM" },
  { value: "amazonpay", label: "Amazon Pay" },
  { value: "cred", label: "CRED" },
  { value: "cash", label: "Cash" },
  { value: "other", label: "Other" },
] as const;

export type UpiApp = (typeof UPI_APPS)[number]["value"];

export const appLabel = (value: string | null | undefined) =>
  UPI_APPS.find((a) => a.value === value)?.label ?? "Unknown";

/** UX-PRINCIPLES §4: every item chip shows an emoji next to its word. Unknown items fall back by category. */
const ITEM_EMOJI: Record<string, string> = {
  milk: "🥛",
  "bread & eggs": "🍞",
  vegetables: "🥬",
  fruits: "🍎",
  groceries: "🛒",
  water: "💧",
  chai: "☕",
  "cutting chai": "☕",
  coffee: "☕",
  snacks: "🍪",
  lunch: "🍱",
  dinner: "🍛",
  "eating out": "🍽️",
  "food delivery": "🛵",
  cigarettes: "🚬",
  paan: "🌿",
  metro: "🚇",
  "auto / cab": "🛺",
  bus: "🚌",
  fuel: "⛽",
  parking: "🅿️",
  "mobile recharge": "📱",
  electricity: "💡",
  internet: "📶",
  rent: "🏠",
  laundry: "🧺",
  medicines: "💊",
  gym: "🏋️",
  movies: "🎬",
  stationery: "✏️",
  "delivery fee": "🧾",
  tip: "🪙",
};

const CATEGORY_EMOJI: Record<string, string> = {
  "food & drinks": "🍽️",
  groceries: "🛒",
  transport: "🚌",
  habits: "🚬",
  "bills & recharge": "🧾",
  health: "💊",
  shopping: "🛍️",
  entertainment: "🎬",
  housing: "🏠",
  other: "🏷️",
};

export function itemEmoji(name: string, categoryName?: string | null) {
  return (
    ITEM_EMOJI[name.toLowerCase()] ?? (categoryName ? CATEGORY_EMOJI[categoryName.toLowerCase()] : undefined) ?? "🏷️"
  );
}

/** DESIGN.md §2.4 category colour token for dots and chart fills. */
export function categoryColour(categoryName?: string | null) {
  const c = (categoryName ?? "").toLowerCase();
  if (c === "food & drinks") return "bg-cat-food";
  if (c === "transport") return "bg-cat-travel";
  if (c === "groceries") return "bg-cat-groceries";
  if (c === "shopping" || c === "entertainment") return "bg-cat-shopping";
  if (c === "habits") return "bg-cat-habits";
  if (c === "bills & recharge" || c === "housing" || c === "health") return "bg-cat-bills";
  return "bg-cat-other";
}

/** UX-PRINCIPLES §2.1 fallback for new users: likely items by amount band. */
export function starterByAmount(paise: number): string[] {
  const r = paise / 100;
  if (r <= 30) return ["Chai", "Cigarettes", "Snacks"];
  if (r <= 80) return ["Snacks", "Auto / cab", "Milk"];
  if (r <= 300) return ["Lunch", "Food delivery", "Groceries"];
  if (r <= 1000) return ["Groceries", "Food delivery", "Mobile recharge"];
  return ["Groceries", "Electricity", "Rent"];
}
