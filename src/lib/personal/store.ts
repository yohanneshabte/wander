/** 
    Device-only storage for the personal dashboard. localStorage, nothing sent to the server. 
    TODO: check for anonimization Typescript utils to protect user data.
*/

import { useCallback, useEffect, useState } from "react";
import { CREDITS_DEFAULT, MEMBERSHIP_DEFAULT } from "./config";
import type { CreditUse, DeviceUse, Gear, HsaSpend, Planned, SaunaSession } from "./calc";

const KEY = "wander-personal-v1";

/** Only counts, dates, venues, gear and amounts. No health fields by design. */
export type PersonalData = {
  sessions: SaunaSession[];
  devices: DeviceUse[];
  planned: Planned[];
  gear: Gear[];
  hsa: HsaSpend[];
  hsaTarget: number;
  credits: { label: string; total: number; used: CreditUse[] };
  membership: { label: string; venueName: string; monthlyPrice: number };
};

export const EMPTY: PersonalData = {
  sessions: [],
  devices: [],
  planned: [],
  gear: [],
  hsa: [],
  hsaTarget: 0,
  credits: { ...CREDITS_DEFAULT, used: [] },
  membership: { ...MEMBERSHIP_DEFAULT },
};

function read(): PersonalData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const { panelTests, ...parsed } = JSON.parse(raw) as Partial<PersonalData> & {
      panelTests?: { id: string; date: string; device: string }[];
    };
    const normalizeVenue = (venue: string) =>
      venue.trim().toLowerCase() === "recovery studio" ? "Studio" : venue;
    return {
      ...EMPTY,
      ...parsed,
      sessions: (parsed.sessions ?? EMPTY.sessions).map((session) => ({
        ...session,
        venue: normalizeVenue(session.venue),
      })),
      planned: (parsed.planned ?? EMPTY.planned).map((plan) => ({
        ...plan,
        venue: normalizeVenue(plan.venue),
      })),
      devices:
        parsed.devices ??
        (panelTests ?? []).map(({ id, date, device }) => ({ id, date, device, note: "" })),
      credits: { ...EMPTY.credits, ...parsed.credits },
      membership: {
        ...EMPTY.membership,
        ...parsed.membership,
        venueName: normalizeVenue(parsed.membership?.venueName ?? EMPTY.membership.venueName),
      },
    };
  } catch {
    return EMPTY;
  }
}

export function usePersonal() {
  const [data, setData] = useState<PersonalData>(EMPTY);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setData(read());
    setReady(true);
  }, []);
  const update = useCallback((fn: (d: PersonalData) => PersonalData) => {
    setData((cur) => {
      const next = fn(cur);
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked; keep in memory */
      }
      return next;
    });
  }, []);
  const clearAll = useCallback(() => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setData(EMPTY);
  }, []);
  return { data, update, ready, clearAll };
}

export function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
