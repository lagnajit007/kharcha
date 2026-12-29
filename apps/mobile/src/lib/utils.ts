import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge must know DESIGN.md's size names, or it treats `text-heading` and `text-text` as two
// colours and drops one of them.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["hero", "title", "screen-title", "heading", "card-title", "body", "label", "caption"] }],
      "font-family": [{ font: ["sans", "sans-semibold", "sans-bold", "sans-heavy"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
