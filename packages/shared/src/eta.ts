import {
  CITY_COORDINATES,
  DEFAULT_DELIVERY_SPEED_KMH,
  PICKUP_HANDOFF_MINUTES,
} from './constants.js';
import { normalizeCity } from './normalizers.js';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface EtaCalculation {
  distanceKm: number;
  prepMinutes: number;
  travelMinutes: number;
  estimatedEtaMinutes: number;
  deliveryFeePaise: number;
  calculationMethod: 'haversine' | 'city_centroid_fallback';
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(from: Coordinates, to: Coordinates): number {
  const R = 6371;
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function resolveDeliveryCoordinates(
  city: string,
  addressLat?: number | null,
  addressLng?: number | null,
): { coords: Coordinates; method: 'haversine' | 'city_centroid_fallback' } {
  if (
    typeof addressLat === 'number' &&
    Number.isFinite(addressLat) &&
    typeof addressLng === 'number' &&
    Number.isFinite(addressLng)
  ) {
    return {
      coords: { lat: addressLat, lng: addressLng },
      method: 'haversine',
    };
  }
  const canonicalCity = normalizeCity(city);
  const fallback = CITY_COORDINATES[canonicalCity] ?? CITY_COORDINATES.Bengaluru;
  return {
    coords: { lat: fallback.lat, lng: fallback.lng },
    method: 'city_centroid_fallback',
  };
}

export function calculateDeliveryFeePaise(distanceKm: number): number {
  if (distanceKm <= 3) return 2000; // ₹20
  if (distanceKm <= 7) return 3000; // ₹30
  return 4000; // ₹40
}

export function calculateDeliveryEta(params: {
  restaurantLat: number;
  restaurantLng: number;
  deliveryCity: string;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
  prepMinutes: number;
}): EtaCalculation {
  const { coords, method } = resolveDeliveryCoordinates(
    params.deliveryCity,
    params.deliveryLat,
    params.deliveryLng,
  );

  const distanceKm = haversineDistanceKm(
    { lat: params.restaurantLat, lng: params.restaurantLng },
    coords,
  );
  const rawTravelMinutes = Math.round(
    (distanceKm / DEFAULT_DELIVERY_SPEED_KMH) * 60 + PICKUP_HANDOFF_MINUTES,
  );
  const travelMinutes = Math.max(5, Math.min(rawTravelMinutes, 45));
  const prepMinutes = Math.max(1, params.prepMinutes);
  const estimatedEtaMinutes = prepMinutes + travelMinutes;
  const deliveryFeePaise = calculateDeliveryFeePaise(distanceKm);

  return {
    distanceKm,
    prepMinutes,
    travelMinutes,
    estimatedEtaMinutes,
    deliveryFeePaise,
    calculationMethod: method,
  };
}
