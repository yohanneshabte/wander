/**
 * Per-user device location, requested on demand.
 *
 * Why this exists: the app used to start from a hardcoded anchor, so every
 * user was treated as standing in one fixed area. Now the origin is unknown
 * (`null`) until the user grants permission or picks an area themselves.
 *
 * Privacy: coordinates are rounded to ~1 km, kept in memory only, and are never
 * stored or sent anywhere. No function in this file touches storage or the
 * network.
 */

export type LatLng = { lat: number; lng: number };

export type LocationState =
  | { status: "idle" }
  | { status: "requesting" }
  | { status: "granted"; origin: LatLng }
  | { status: "denied" }
  | { status: "unavailable" }
  | { status: "timeout" };

/** The slice of the browser Geolocation API we use, so tests can fake it. */
export type GeolocationLike = {
  getCurrentPosition(
    success: (pos: { coords: { latitude: number; longitude: number } }) => void,
    error: (err: { code: number }) => void,
    options?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number },
  ): void;
};

// Standard GeolocationPositionError codes.
const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;
const TIMEOUT = 3;

/** Two decimal places is roughly 1 km, plenty for a 100 mile search. */
export function roundCoord(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Returns a rounded origin, or null if the numbers are not real coordinates. */
export function toOrigin(lat: number, lng: number): LatLng | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat: roundCoord(lat), lng: roundCoord(lng) };
}

export function stateFromError(code: number): LocationState {
  if (code === PERMISSION_DENIED) return { status: "denied" };
  if (code === TIMEOUT) return { status: "timeout" };
  if (code === POSITION_UNAVAILABLE) return { status: "unavailable" };
  return { status: "unavailable" };
}

/**
 * Ask the browser (or the Android WebView shell) for the user's position.
 * Never rejects: every failure becomes a `LocationState` the UI can show.
 * Call it from a user action (a button tap) so the permission prompt has
 * context, and so WebView shells can answer it.
 */
export function requestDeviceLocation(
  geo: GeolocationLike | null | undefined,
  options: { timeoutMs?: number } = {},
): Promise<LocationState> {
  if (!geo) return Promise.resolve({ status: "unavailable" });
  return new Promise((resolve) => {
    try {
      geo.getCurrentPosition(
        (pos) => {
          const origin = toOrigin(pos.coords.latitude, pos.coords.longitude);
          resolve(origin ? { status: "granted", origin } : { status: "unavailable" });
        },
        (err) => resolve(stateFromError(err.code)),
        {
          // Coarse is enough, and avoids needing a precise-location grant.
          enableHighAccuracy: false,
          timeout: options.timeoutMs ?? 10_000,
          maximumAge: 5 * 60_000,
        },
      );
    } catch {
      resolve({ status: "unavailable" });
    }
  });
}

/** Short, friendly message for a state, or null when nothing needs saying. */
export function describeState(state: LocationState): string | null {
  switch (state.status) {
    case "requesting":
      return "Asking your device for your location…";
    case "granted":
      return "Using your location (rounded, kept on this device).";
    case "denied":
      return "Location is off for this app. You can pick an area below, or allow location in your settings.";
    case "timeout":
      return "Your location took too long. Try again, or pick an area below.";
    case "unavailable":
      return "Your location is not available right now. Pick an area below.";
    case "idle":
      return null;
  }
}
