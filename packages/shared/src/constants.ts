import { OrderStatus } from '@twiggy/database';

export const HIGH_VALUE_THRESHOLD_PAISE = 200000; // ₹2,000
export const DEFAULT_CONFIRMATION_TTL_SECONDS = 600; // 10 minutes
export const DEFAULT_DELIVERY_SPEED_KMH = 22;
export const PICKUP_HANDOFF_MINUTES = 4;

export interface CityCoordinates {
  lat: number;
  lng: number;
  defaultAddressLine: string;
}

export const CITY_COORDINATES: Record<string, CityCoordinates> = {
  Bengaluru: {
    lat: 12.9716,
    lng: 77.5946,
    defaultAddressLine: '12th Main, Indiranagar, Bengaluru',
  },
  Mumbai: {
    lat: 19.076,
    lng: 72.8777,
    defaultAddressLine: 'Linking Road, Bandra West, Mumbai',
  },
  Delhi: {
    lat: 28.6139,
    lng: 77.209,
    defaultAddressLine: 'Connaught Place, New Delhi',
  },
  Hyderabad: {
    lat: 17.385,
    lng: 78.4867,
    defaultAddressLine: 'Road No. 12, Banjara Hills, Hyderabad',
  },
  Pune: {
    lat: 18.5204,
    lng: 73.8567,
    defaultAddressLine: 'FC Road, Shivajinagar, Pune',
  },
  Chennai: {
    lat: 13.0827,
    lng: 80.2707,
    defaultAddressLine: 'Cathedral Road, Gopalapuram, Chennai',
  },
};

export const CITY_ALIASES: Record<string, string> = {
  bengaluru: 'Bengaluru',
  bangalore: 'Bengaluru',
  blr: 'Bengaluru',
  mumbai: 'Mumbai',
  bombay: 'Mumbai',
  delhi: 'Delhi',
  'new delhi': 'Delhi',
  ncr: 'Delhi',
  hyderabad: 'Hyderabad',
  hyd: 'Hyderabad',
  pune: 'Pune',
  chennai: 'Chennai',
  madras: 'Chennai',
};

export const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  tree_nut: 'tree_nut',
  'tree_nuts': 'tree_nut',
  'tree nut': 'tree_nut',
  'tree nuts': 'tree_nut',
  treenut: 'tree_nut',
  treenuts: 'tree_nut',
  cashew: 'tree_nut',
  almond: 'tree_nut',
  walnut: 'tree_nut',
  dairy: 'dairy',
  milk: 'dairy',
  lactose: 'dairy',
  cheese: 'dairy',
  gluten: 'gluten',
  wheat: 'gluten',
  soy: 'soy',
  soya: 'soy',
  soybean: 'soy',
  egg: 'egg',
  eggs: 'egg',
  shellfish: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  shrimp: 'shellfish',
  crab: 'shellfish',
};

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export const CANCELLABLE_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'PLACED',
  'ACCEPTED',
]);
