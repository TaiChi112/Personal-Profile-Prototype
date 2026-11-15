export type ClassValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | ClassValue[];

/** Deterministically joins non-empty CSS class tokens without extra runtime dependencies. */
export function cn(...inputs: ClassValue[]): string {
  const tokens: string[] = [];
  for (const item of inputs) {
    if (!item && item !== 0) continue;
    if (Array.isArray(item)) {
      const nested = cn(...item);
      if (nested) tokens.push(nested);
    } else if (typeof item === "string" || typeof item === "number") {
      const trimmed = String(item).trim();
      if (trimmed) tokens.push(trimmed);
    }
  }
  return tokens.join(" ");
}
