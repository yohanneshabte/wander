import { useCallback, useMemo, useState } from "react";
import { requestDeviceLocation, type LocationState } from "./geolocation";
import { resolveOrigin, type AreaKey } from "./rank";

/**
 * React state for "where is this user". Starts with no origin. Nothing is
 * requested on mount: the permission prompt only appears after a tap on
 * `request()`, which is also what lets the Android WebView shell answer it.
 */
export function useUserLocation() {
  const [state, setState] = useState<LocationState>({ status: "idle" });
  const [area, setArea] = useState<AreaKey | null>(null);

  const request = useCallback(async () => {
    setState({ status: "requesting" });
    const geo = typeof navigator === "undefined" ? undefined : navigator.geolocation;
    const next = await requestDeviceLocation(geo);
    setState(next);
    if (next.status === "granted") setArea(null);
  }, []);

  const chooseArea = useCallback((key: AreaKey | null) => {
    setArea(key);
    if (key) setState((s) => (s.status === "granted" ? { status: "idle" } : s));
  }, []);

  const origin = useMemo(() => resolveOrigin(state, area), [state, area]);

  return { state, area, origin, request, chooseArea };
}

export type UserLocation = ReturnType<typeof useUserLocation>;
