import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { prisma, DietType, VegType } from './index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const RestaurantRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  city: z.string().min(1),
  cuisine: z.string().min(1),
  description: z.string(),
  lat: z.number().finite(),
  lng: z.number().finite(),
  rating: z.number().min(0).max(5),
  open_hours: z.string().min(1),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

const DishRecordSchema = z.object({
  id: z.string().min(1),
  restaurant_id: z.string().min(1),
  name: z.string().min(1),
  veg_type: z.enum(['veg', 'egg', 'nonveg']),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.string()).nullable().optional(),
  price: z.number().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});

function mapVegType(value: 'veg' | 'egg' | 'nonveg'): VegType {
  switch (value) {
    case 'veg':
      return VegType.VEG;
    case 'egg':
      return VegType.EGG;
    case 'nonveg':
      return VegType.NONVEG;
  }
}

function normalizeAllergens(raw: string[] | null | undefined): {
  allergens: string[];
  known: boolean;
} {
  if (!Array.isArray(raw)) {
    return { allergens: [], known: false };
  }
  const normalized = raw
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0 && item !== 'unknown');
  const hasUnknown = raw.some((item) => item.trim().toLowerCase() === 'unknown');
  return {
    allergens: Array.from(new Set(normalized)),
    known: !hasUnknown,
  };
}

export interface SeedReport {
  restaurantsTotal: number;
  restaurantsImported: number;
  dishesTotal: number;
  dishesImported: number;
  errors: Array<{ entity: 'restaurant' | 'dish'; index: number; id?: string; reason: string }>;
}

export async function runSeed(datasetDir?: string): Promise<SeedReport> {
  const resolvedDir =
    datasetDir ?? path.join(ROOT_DIR, 'dataset', 'twiggy_genie_v1');

  const restaurantsPath = path.join(resolvedDir, 'restaurants.json');
  const dishesPath = path.join(resolvedDir, 'dishes.json');

  if (!fs.existsSync(restaurantsPath) || !fs.existsSync(dishesPath)) {
    throw new Error(`Dataset files not found in ${resolvedDir}`);
  }

  const rawRestaurants = JSON.parse(fs.readFileSync(restaurantsPath, 'utf8')) as unknown[];
  const rawDishes = JSON.parse(fs.readFileSync(dishesPath, 'utf8')) as unknown[];

  const report: SeedReport = {
    restaurantsTotal: rawRestaurants.length,
    restaurantsImported: 0,
    dishesTotal: rawDishes.length,
    dishesImported: 0,
    errors: [],
  };

  const validRestaurants: z.infer<typeof RestaurantRecordSchema>[] = [];
  const seenRestaurantIds = new Set<string>();

  for (let i = 0; i < rawRestaurants.length; i++) {
    const parsed = RestaurantRecordSchema.safeParse(rawRestaurants[i]);
    if (!parsed.success) {
      report.errors.push({
        entity: 'restaurant',
        index: i,
        id: (rawRestaurants[i] as Record<string, unknown>)?.id as string | undefined,
        reason: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
      });
      continue;
    }
    if (seenRestaurantIds.has(parsed.data.id)) {
      report.errors.push({
        entity: 'restaurant',
        index: i,
        id: parsed.data.id,
        reason: `Duplicate restaurant id ${parsed.data.id}`,
      });
      continue;
    }
    seenRestaurantIds.add(parsed.data.id);
    validRestaurants.push(parsed.data);
  }

  const validDishes: z.infer<typeof DishRecordSchema>[] = [];
  const seenDishIds = new Set<string>();

  for (let i = 0; i < rawDishes.length; i++) {
    const parsed = DishRecordSchema.safeParse(rawDishes[i]);
    if (!parsed.success) {
      report.errors.push({
        entity: 'dish',
        index: i,
        id: (rawDishes[i] as Record<string, unknown>)?.id as string | undefined,
        reason: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
      });
      continue;
    }
    if (!seenRestaurantIds.has(parsed.data.restaurant_id)) {
      report.errors.push({
        entity: 'dish',
        index: i,
        id: parsed.data.id,
        reason: `Orphan restaurant_id ${parsed.data.restaurant_id}`,
      });
      continue;
    }
    if (seenDishIds.has(parsed.data.id)) {
      report.errors.push({
        entity: 'dish',
        index: i,
        id: parsed.data.id,
        reason: `Duplicate dish id ${parsed.data.id}`,
      });
      continue;
    }
    seenDishIds.add(parsed.data.id);
    validDishes.push(parsed.data);
  }

  // Upsert restaurants in transaction batches (idempotent)
  const CHUNK_SIZE = 100;
  for (let i = 0; i < validRestaurants.length; i += CHUNK_SIZE) {
    const chunk = validRestaurants.slice(i, i + CHUNK_SIZE);
    await prisma.$transaction(
      chunk.map((r) =>
        prisma.restaurant.upsert({
          where: { id: r.id },
          update: {
            name: r.name,
            city: r.city,
            cuisine: r.cuisine,
            description: r.description,
            lat: r.lat,
            lng: r.lng,
            rating: r.rating,
            openHours: r.open_hours,
            isOpen: r.is_open,
            priceBand: r.price_band,
          },
          create: {
            id: r.id,
            name: r.name,
            city: r.city,
            cuisine: r.cuisine,
            description: r.description,
            lat: r.lat,
            lng: r.lng,
            rating: r.rating,
            openHours: r.open_hours,
            isOpen: r.is_open,
            priceBand: r.price_band,
          },
        }),
      ),
    );
    report.restaurantsImported += chunk.length;
  }

  // Upsert dishes in transaction batches (idempotent)
  const DISH_CHUNK = 250;
  for (let i = 0; i < validDishes.length; i += DISH_CHUNK) {
    const chunk = validDishes.slice(i, i + DISH_CHUNK);
    await prisma.$transaction(
      chunk.map((d) => {
        const { allergens, known } = normalizeAllergens(d.allergens);
        const pricePaise = Math.round(d.price * 100);
        return prisma.dish.upsert({
          where: { id: d.id },
          update: {
            restaurantId: d.restaurant_id,
            name: d.name,
            vegType: mapVegType(d.veg_type),
            jainFriendly: d.jain_friendly,
            spiceLevel: d.spice_level,
            allergens,
            allergenInfoKnown: known,
            pricePaise,
            prepMinutes: d.prep_minutes,
            rating: d.rating,
            isAvailable: true,
          },
          create: {
            id: d.id,
            restaurantId: d.restaurant_id,
            name: d.name,
            vegType: mapVegType(d.veg_type),
            jainFriendly: d.jain_friendly,
            spiceLevel: d.spice_level,
            allergens,
            allergenInfoKnown: known,
            pricePaise,
            prepMinutes: d.prep_minutes,
            rating: d.rating,
            isAvailable: true,
          },
        });
      }),
    );
    report.dishesImported += chunk.length;
  }

  // Ensure a default demo user exists (idempotent, password hash for DemoPass123!)
  // bcryptjs hash is NOT imported here to avoid dependency cycle; API / demo login handles registration or pre-seeded hash
  const demoEmail = 'aarav@twiggygenie.ai';
  const existingDemo = await prisma.user.findUnique({ where: { email: demoEmail } });
  if (!existingDemo) {
    // Pre-computed bcrypt hash ($2b$10$...) will be created by auth service or seed helper; we leave user creation to auth/demo or seed with valid scrypt/bcrypt only if needed.
    // Using dynamic import if needed, or creating profile only when registered. Let's keep DB seed focused on the dataset!
    void DietType;
  }

  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runSeed()
    .then(async (report) => {
      console.log('=== Twiggy Genie Seed Report ===');
      console.log(`Restaurants: ${report.restaurantsImported}/${report.restaurantsTotal} imported`);
      console.log(`Dishes:      ${report.dishesImported}/${report.dishesTotal} imported`);
      if (report.errors.length > 0) {
        console.warn(`Import errors (${report.errors.length}):`);
        for (const err of report.errors) {
          console.warn(` - [${err.entity} #${err.index} ${err.id ?? ''}] ${err.reason}`);
        }
      } else {
        console.log('Import errors: 0');
      }
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
