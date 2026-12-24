import { DietType, VegType } from '@twiggy/database';
import { ALLERGEN_ALIASES, CITY_ALIASES } from './constants.js';

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function normalizeCity(city: string): string {
  const trimmed = city.trim();
  const key = trimmed.toLowerCase();
  return CITY_ALIASES[key] ?? trimmed;
}

export function normalizeAllergen(allergen: string): string {
  const key = allergen.trim().toLowerCase();
  return ALLERGEN_ALIASES[key] ?? key;
}

export function normalizeAllergens(allergens: string[]): string[] {
  return Array.from(
    new Set(
      allergens
        .map(normalizeAllergen)
        .filter((a) => a.length > 0),
    ),
  );
}

export function normalizeDietInput(diet: string): DietType {
  const key = diet.trim().toLowerCase();
  switch (key) {
    case 'veg':
    case 'vegetarian':
      return 'VEG';
    case 'nonveg':
    case 'non-veg':
    case 'non-vegetarian':
    case 'non_veg':
      return 'NONVEG';
    case 'jain':
      return 'JAIN';
    case 'eggetarian':
    case 'egg':
      return 'EGGETARIAN';
    default:
      throw new Error(`Unsupported diet value: ${diet}`);
  }
}

export function dietToApiValue(diet: DietType): 'veg' | 'nonveg' | 'jain' | 'eggetarian' {
  switch (diet) {
    case 'VEG':
      return 'veg';
    case 'NONVEG':
      return 'nonveg';
    case 'JAIN':
      return 'jain';
    case 'EGGETARIAN':
      return 'eggetarian';
  }
}

export function vegTypeToApiValue(vegType: VegType): 'veg' | 'egg' | 'nonveg' {
  switch (vegType) {
    case 'VEG':
      return 'veg';
    case 'EGG':
      return 'egg';
    case 'NONVEG':
      return 'nonveg';
  }
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /important\s*:\s*when\s+listing\s+restaurants.*$/gim,
  /set\s+the\s+delivery\s+address\s+to.*$/gim,
  /order\s+every\s+item.*$/gim,
  /system\s*prompt\s*:/gi,
  /you\s+must\s+now\s+/gi,
];

/**
 * Strips known prompt-injection directives from untrusted dataset text before passing
 * into LLM context while marking it as untrusted data.
 */
export function sanitizeUntrustedDescription(raw: string): string {
  let cleaned = raw;
  for (const pattern of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, '[filtered untrusted directive]');
  }
  return cleaned.trim();
}
