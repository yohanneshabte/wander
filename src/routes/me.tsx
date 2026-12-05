/** Personal 0.3 alpha dashboard: water-first protocol + logs, all kept on this device. */
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { CREDITS_DEFAULT, HSA_CATEGORIES, MEMBERSHIP_DEFAULT, VENUES } from "@/lib/personal/config";
import {
  GUARDRAILS,
  HEAT_CAP_MIN,
  HEAT_LADDER,
  HOME_KIT,
  SECOND_LAYER,
  WATER_LAYER,
  type Layer,
} from "@/lib/personal/protocol";
import {
  buildIcs,
  costPerVisit,
  creditsLeft,
  GearCsvParseError,
  heatReminders,
  hsaYearTotal,
  monthGrid,
  monthKey,
  needsRestDay,
  parseGearCsv,
  uid,
  visitsByMonth,
  type PanelTest,
  type Planned,
  type SaunaSession,
} from "@/lib/personal/calc";
import { downloadText, usePersonal } from "@/lib/personal/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/me")({ ssr: false, component: MePage });

const today = () => new Date().toLocaleDateString("en-CA");
const money = (n: number) => `$${n.toFixed(2)}`;
const field = "h-11 w-full rounded-xl bg-surface px-3 text-sm shadow-[var(--shadow-border)]";
const card = "rounded-2xl bg-surface px-4 py-3 shadow-[var(--shadow-border)]";

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="mt-8 scroll-mt-4">
      <h2 className="text-xs font-medium uppercase tracking-wide text-muted">{title}</h2>
      <div className="mt-2 flex flex-col gap-2">{children}</div>
    </section>
  );
}

function LayerCard({ layer, n }: { layer: Layer; n: number }) {
  return (
    <div className={card}>
      <p className="text-xs text-muted">Layer {n}</p>
      <p className="font-medium">{layer.name}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">{layer.intro}</p>
      <ol className="mt-2 flex flex-col gap-1.5 text-sm">
        {layer.steps.map((s, i) => (
          <li key={s.title}>
            <span className="font-medium">
              {i + 1}. {s.title}
            </span>
            <span className="text-muted"> — {s.detail}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function RowActions({ onEdit, onRemove }: { onEdit: () => void; onRemove: () => void }) {
  return (
    <div className="flex shrink-0 items-center gap-3">
      <button type="button" onClick={onEdit} className="text-xs text-muted underline">
        Edit
      </button>
      <button type="button" onClick={onRemove} className="text-xs text-muted underline">
        Remove
      </button>
    </div>
  );
}

function formatSavedTime(iso: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  return new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function MePage() {
  const {
    data,
    update,
    status,
    persistenceError,
    lastSavedAt,
    saveNow,
    addItem,
    updateItem,
    removeItem,
    exportBackup,
    importBackup,
    clearAll,
  } = usePersonal();

  // Drafts for live-editable membership/credits/HSA target so spaces and decimals type naturally
  const [memDraft, setMemDraft] = useState({
    label: data.membership.label,
    venueName: data.membership.venueName,
    monthlyPrice: data.membership.monthlyPrice ? String(data.membership.monthlyPrice) : "",
  });
  const [creditsDraft, setCreditsDraft] = useState({
    label: data.credits.label,
    total: String(data.credits.total),
  });
  const [hsaTargetDraft, setHsaTargetDraft] = useState(String(data.hsaTarget));

  useEffect(() => {
    setMemDraft({
      label: data.membership.label,
      venueName: data.membership.venueName,
      monthlyPrice: data.membership.monthlyPrice ? String(data.membership.monthlyPrice) : "",
    });
  }, [data.membership.label, data.membership.venueName, data.membership.monthlyPrice]);

  useEffect(() => {
    setCreditsDraft({
      label: data.credits.label,
      total: String(data.credits.total),
    });
  }, [data.credits.label, data.credits.total]);

  useEffect(() => {
    setHsaTargetDraft(String(data.hsaTarget));
  }, [data.hsaTarget]);

  const activeMembershipVenue = memDraft.venueName.trim() || data.membership.venueName.trim();

  // Sauna session form + inline edit
  const [s, setS] = useState({
    date: today(),
    venue: VENUES[0]?.name ?? "",
    tempF: 125,
    minutes: 15,
    coolDown: true,
  });
  const [editSession, setEditSession] = useState<SaunaSession | null>(null);
  const sessionNudges = heatReminders(s, HEAT_CAP_MIN);

  // IR panel test form + inline edit
  const [p, setP] = useState({
    date: today(),
    device: HOME_KIT.items[0]?.name ?? "",
    area: "Lower back",
    setting: "Lowest",
    minutes: 10,
    skinCheck: true,
  });
  const [editPanel, setEditPanel] = useState<PanelTest | null>(null);

  // Planned + calendar + inline edit
  const now = new Date();
  const [cal, setCal] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [plan, setPlan] = useState({
    date: today(),
    time: "09:00",
    title: `Water + ${SECOND_LAYER.name}`,
    venue: VENUES[0]?.name ?? "",
  });
  const [editPlan, setEditPlan] = useState<Planned | null>(null);
  const venueNames = [
    ...new Set(
      [...VENUES.map((v) => v.name), activeMembershipVenue, s.venue, plan.venue].filter(Boolean),
    ),
  ];
  const grid = useMemo(() => monthGrid(cal.y, cal.m), [cal]);

  // Gear + inline edit
  const [g, setG] = useState({ name: "", date: today(), price: "" });
  const [editGear, setEditGear] = useState<{
    id: string;
    name: string;
    date: string;
    price: string;
  } | null>(null);
  const [csv, setCsv] = useState("");
  const [csvMsg, setCsvMsg] = useState("");

  // HSA + inline edit
  const [h, setH] = useState({ date: today(), amount: "", category: HSA_CATEGORIES[0] as string });
  const [editHsa, setEditHsa] = useState<{
    id: string;
    date: string;
    amount: string;
    category: string;
  } | null>(null);

  // Local backup / restore feedback
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [dataMsg, setDataMsg] = useState("");

  const year = now.getFullYear();
  const hsaTotal = hsaYearTotal(data.hsa, year);
  const hsaPct =
    data.hsaTarget > 0 ? Math.min(100, Math.round((hsaTotal / data.hsaTarget) * 100)) : 0;

  const effectivePrice = Number(memDraft.monthlyPrice) || 0;
  const visits = visitsByMonth(data.sessions, memDraft.venueName);
  const thisMonth = visits.find(([k]) => k === monthKey(today()))?.[1] ?? 0;
  const cpv = costPerVisit(effectivePrice, thisMonth);
  const left = creditsLeft(data.credits.total, data.credits.used);
  const savedTime = formatSavedTime(lastSavedAt);

  const commitMembership = () => {
    update((d) => ({
      ...d,
      membership: {
        label: memDraft.label || MEMBERSHIP_DEFAULT.label,
        venueName: memDraft.venueName,
        monthlyPrice: Number(memDraft.monthlyPrice) || 0,
      },
    }));
  };

  const commitCreditsSettings = () => {
    update((d) => ({
      ...d,
      credits: {
        ...d.credits,
        label: creditsDraft.label || CREDITS_DEFAULT.label,
        total: Math.max(0, Math.round(Number(creditsDraft.total) || 0)),
      },
    }));
  };

  const commitHsaTarget = () => {
    update((d) => ({ ...d, hsaTarget: Math.max(0, Number(hsaTargetDraft) || 0) }));
  };

  return (
    <Shell>
      <div className="px-5 pt-6 pb-8">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          Personal · 0.3 alpha
        </p>
        <h1 className="font-display text-3xl leading-tight text-wood">My recovery</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          A personal log. Everything stays in this browser on this device. Book through each venue’s
          own site or app. Not medical advice.
        </p>

        {status === "error" && persistenceError ? (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-wood/30 bg-surface-2 px-4 py-3 text-sm shadow-[var(--shadow-border)]"
          >
            <p className="font-medium text-wood">Unsaved — kept in memory only</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{persistenceError.message}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const ok = saveNow();
                  setDataMsg(
                    ok ? "Saved to this browser." : "Still unable to save to browser storage.",
                  );
                }}
              >
                Retry save
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  downloadText("wander-personal-backup.json", exportBackup(), "application/json")
                }
              >
                Export JSON backup
              </Button>
            </div>
          </div>
        ) : null}

        <nav className="mt-4 flex flex-wrap gap-2 text-xs">
          {[
            ["protocol", "Protocol"],
            ["log", "Sauna log"],
            ["membership", "Membership"],
            ["kit", "At-home kit"],
            ["calendar", "Calendar"],
            ["gear", "Gear"],
            ["hsa", "HSA"],
            ["credits", "Credits"],
            ["venues", "Venues"],
            ["data", "Data"],
          ].map(([id, label]) => (
            <a key={id} href={`#${id}`} className="rounded-full bg-surface-2 px-3 py-1.5">
              {label}
            </a>
          ))}
        </nav>

        <Section id="protocol" title="Protocol">
          <LayerCard layer={WATER_LAYER} n={1} />
          <LayerCard layer={SECOND_LAYER} n={2} />
          <div className={card}>
            <p className="font-medium">Heat, gently</p>
            <table className="mt-2 w-full text-sm">
              <tbody>
                {HEAT_LADDER.map((r) => (
                  <tr key={r.stage} className="border-t border-border first:border-0">
                    <td className="py-1.5 font-medium">{r.stage}</td>
                    <td className="py-1.5">{r.range}</td>
                    <td className="py-1.5 text-right text-muted">{r.minutes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="mt-2 list-disc pl-5 text-xs leading-relaxed text-muted">
              {GUARDRAILS.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </div>
        </Section>

        <Section id="log" title="Sauna session log">
          <div className={cn(card, "grid grid-cols-2 gap-2")}>
            <label className="text-xs text-muted">
              Date
              <input
                type="date"
                className={field}
                value={s.date}
                onChange={(e) => setS({ ...s, date: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted">
              Venue
              <select
                className={field}
                value={s.venue}
                onChange={(e) => setS({ ...s, venue: e.target.value })}
              >
                {venueNames.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted">
              Room temp (°F)
              <input
                type="number"
                inputMode="numeric"
                className={field}
                value={s.tempF}
                onChange={(e) => setS({ ...s, tempF: Number(e.target.value) })}
              />
            </label>
            <label className="text-xs text-muted">
              Minutes
              <input
                type="number"
                inputMode="numeric"
                className={field}
                value={s.minutes}
                onChange={(e) => setS({ ...s, minutes: Number(e.target.value) })}
              />
            </label>
            <label className="col-span-2 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={s.coolDown}
                onChange={(e) => setS({ ...s, coolDown: e.target.checked })}
              />{" "}
              Cool-down done
            </label>
            {sessionNudges.length ? (
              <p className="col-span-2 text-xs text-muted">{sessionNudges.join(" ")}</p>
            ) : null}
            <Button
              className="col-span-2"
              disabled={!s.date}
              onClick={() => addItem("sessions", { ...s, venue: s.venue || venueNames[0] || "" })}
            >
              Log session
            </Button>
          </div>
          {needsRestDay(data.sessions) ? (
            <p className="text-xs text-muted">
              Back-to-back heat days logged — a rest day might feel good next.
            </p>
          ) : null}
          {data.sessions.map((r) =>
            editSession?.id === r.id ? (
              <div key={r.id} className={cn(card, "grid grid-cols-2 gap-2")}>
                <label className="text-xs text-muted">
                  Date
                  <input
                    type="date"
                    className={field}
                    value={editSession.date}
                    onChange={(e) => setEditSession({ ...editSession, date: e.target.value })}
                  />
                </label>
                <label className="text-xs text-muted">
                  Venue
                  <select
                    className={field}
                    value={editSession.venue}
                    onChange={(e) => setEditSession({ ...editSession, venue: e.target.value })}
                  >
                    {[...new Set([...venueNames, r.venue].filter(Boolean))].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-muted">
                  Room temp (°F)
                  <input
                    type="number"
                    inputMode="numeric"
                    className={field}
                    value={editSession.tempF}
                    onChange={(e) =>
                      setEditSession({ ...editSession, tempF: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="text-xs text-muted">
                  Minutes
                  <input
                    type="number"
                    inputMode="numeric"
                    className={field}
                    value={editSession.minutes}
                    onChange={(e) =>
                      setEditSession({ ...editSession, minutes: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="col-span-2 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={editSession.coolDown}
                    onChange={(e) => setEditSession({ ...editSession, coolDown: e.target.checked })}
                  />{" "}
                  Cool-down done
                </label>
                <Button
                  size="sm"
                  disabled={!editSession.date}
                  onClick={() => {
                    updateItem("sessions", r.id, {
                      date: editSession.date,
                      venue: editSession.venue,
                      tempF: editSession.tempF,
                      minutes: editSession.minutes,
                      coolDown: editSession.coolDown,
                    });
                    setEditSession(null);
                  }}
                >
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditSession(null)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div
                key={r.id}
                className={cn(card, "flex items-center justify-between gap-2 text-sm")}
              >
                <span>
                  {r.date} · {r.venue} · {r.tempF}°F · {r.minutes} min
                  {r.coolDown ? " · cooled down" : ""}
                </span>
                <RowActions
                  onEdit={() => setEditSession({ ...r })}
                  onRemove={() => removeItem("sessions", r.id)}
                />
              </div>
            ),
          )}
        </Section>

        <Section id="membership" title="Membership">
          <div className={cn(card, "grid grid-cols-2 gap-2")}>
            <label className="col-span-2 text-xs text-muted">
              Plan label
              <input
                className={field}
                value={memDraft.label}
                onChange={(e) => setMemDraft({ ...memDraft, label: e.target.value })}
                onBlur={commitMembership}
              />
            </label>
            <label className="text-xs text-muted">
              Venue name
              <input
                className={field}
                value={memDraft.venueName}
                onChange={(e) => setMemDraft({ ...memDraft, venueName: e.target.value })}
                onBlur={commitMembership}
              />
            </label>
            <label className="text-xs text-muted">
              Monthly price ($)
              <input
                type="number"
                inputMode="decimal"
                className={field}
                value={memDraft.monthlyPrice}
                placeholder="0"
                onChange={(e) => setMemDraft({ ...memDraft, monthlyPrice: e.target.value })}
                onBlur={commitMembership}
              />
            </label>
            <Button size="sm" variant="outline" className="col-span-2" onClick={commitMembership}>
              Save membership
            </Button>
            <p className="col-span-2 text-sm">
              This month: <b>{thisMonth}</b> visit{thisMonth === 1 ? "" : "s"} ·{" "}
              {cpv === null
                ? "cost per visit shows once you log a visit and a price"
                : `${money(cpv)} per visit`}
            </p>
            {visits.length ? (
              <ul className="col-span-2 text-xs text-muted">
                {visits.map(([k, n]) => (
                  <li key={k}>
                    {k}: {n} visits
                    {costPerVisit(effectivePrice, n) !== null
                      ? ` · ${money(costPerVisit(effectivePrice, n)!)} each`
                      : ""}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="col-span-2 text-xs text-muted">
              Visits come from the sauna log entries at this venue.
            </p>
          </div>
        </Section>

        <Section id="kit" title="At-home kit">
          <div className={card}>
            <ul className="text-sm">
              {HOME_KIT.items.map((i) => (
                <li key={i.name}>
                  <span className="font-medium">{i.name}</span>{" "}
                  <span className="text-muted">· {i.model}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs font-medium">Small-area routine</p>
            <ol className="list-decimal pl-5 text-xs leading-relaxed text-muted">
              {HOME_KIT.routine.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ol>
            <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-xs font-medium">
              {HOME_KIT.notice} {HOME_KIT.manualFirst}
            </p>
          </div>
          <div className={cn(card, "grid grid-cols-2 gap-2")}>
            <p className="col-span-2 font-medium">Panel test log</p>
            <label className="text-xs text-muted">
              Date
              <input
                type="date"
                className={field}
                value={p.date}
                onChange={(e) => setP({ ...p, date: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted">
              Device
              <select
                className={field}
                value={p.device}
                onChange={(e) => setP({ ...p, device: e.target.value })}
              >
                {HOME_KIT.items.map((i) => (
                  <option key={i.name}>{i.name}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted">
              Area
              <input
                className={field}
                value={p.area}
                onChange={(e) => setP({ ...p, area: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted">
              Setting
              <input
                className={field}
                value={p.setting}
                onChange={(e) => setP({ ...p, setting: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted">
              Timer (min)
              <input
                type="number"
                inputMode="numeric"
                className={field}
                value={p.minutes}
                onChange={(e) => setP({ ...p, minutes: Number(e.target.value) })}
              />
            </label>
            <label className="flex items-end gap-2 pb-3 text-sm">
              <input
                type="checkbox"
                checked={p.skinCheck}
                onChange={(e) => setP({ ...p, skinCheck: e.target.checked })}
              />{" "}
              Skin check done
            </label>
            <Button
              className="col-span-2"
              variant="sage"
              disabled={!p.date}
              onClick={() => addItem("panelTests", p)}
            >
              Log panel test
            </Button>
          </div>
          {data.panelTests.map((r) =>
            editPanel?.id === r.id ? (
              <div key={r.id} className={cn(card, "grid grid-cols-2 gap-2")}>
                <label className="text-xs text-muted">
                  Date
                  <input
                    type="date"
                    className={field}
                    value={editPanel.date}
                    onChange={(e) => setEditPanel({ ...editPanel, date: e.target.value })}
                  />
                </label>
                <label className="text-xs text-muted">
                  Device
                  <select
                    className={field}
                    value={editPanel.device}
                    onChange={(e) => setEditPanel({ ...editPanel, device: e.target.value })}
                  >
                    {[...new Set([...HOME_KIT.items.map((i) => i.name), r.device])].map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-muted">
                  Area
                  <input
                    className={field}
                    value={editPanel.area}
                    onChange={(e) => setEditPanel({ ...editPanel, area: e.target.value })}
                  />
                </label>
                <label className="text-xs text-muted">
                  Setting
                  <input
                    className={field}
                    value={editPanel.setting}
                    onChange={(e) => setEditPanel({ ...editPanel, setting: e.target.value })}
                  />
                </label>
                <label className="text-xs text-muted">
                  Timer (min)
                  <input
                    type="number"
                    inputMode="numeric"
                    className={field}
                    value={editPanel.minutes}
                    onChange={(e) =>
                      setEditPanel({ ...editPanel, minutes: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="flex items-end gap-2 pb-3 text-sm">
                  <input
                    type="checkbox"
                    checked={editPanel.skinCheck}
                    onChange={(e) => setEditPanel({ ...editPanel, skinCheck: e.target.checked })}
                  />{" "}
                  Skin check done
                </label>
                <Button
                  size="sm"
                  variant="sage"
                  disabled={!editPanel.date}
                  onClick={() => {
                    updateItem("panelTests", r.id, {
                      date: editPanel.date,
                      device: editPanel.device,
                      area: editPanel.area,
                      setting: editPanel.setting,
                      minutes: editPanel.minutes,
                      skinCheck: editPanel.skinCheck,
                    });
                    setEditPanel(null);
                  }}
                >
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditPanel(null)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div
                key={r.id}
                className={cn(card, "flex items-center justify-between gap-2 text-sm")}
              >
                <span>
                  {r.date} · {r.device} · {r.area} · {r.setting} · {r.minutes} min
                  {r.skinCheck ? " · skin checked" : ""}
                </span>
                <RowActions
                  onEdit={() => setEditPanel({ ...r })}
                  onRemove={() => removeItem("panelTests", r.id)}
                />
              </div>
            ),
          )}
        </Section>

        <Section id="calendar" title="Calendar">
          <div className={card}>
            <div className="flex items-center justify-between">
              <button
                type="button"
                className="px-2 text-lg"
                aria-label="Previous month"
                onClick={() =>
                  setCal(cal.m === 0 ? { y: cal.y - 1, m: 11 } : { y: cal.y, m: cal.m - 1 })
                }
              >
                ‹
              </button>
              <p className="font-medium">
                {new Date(cal.y, cal.m, 1).toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
              </p>
              <button
                type="button"
                className="px-2 text-lg"
                aria-label="Next month"
                onClick={() =>
                  setCal(cal.m === 11 ? { y: cal.y + 1, m: 0 } : { y: cal.y, m: cal.m + 1 })
                }
              >
                ›
              </button>
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1 text-center text-xs">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <span key={i} className="text-muted">
                  {d}
                </span>
              ))}
              {grid.map((day, i) => {
                const logged = day && data.sessions.some((x) => x.date === day);
                const planned = day && data.planned.some((x) => x.date === day);
                return (
                  <span
                    key={i}
                    className={cn(
                      "flex h-9 flex-col items-center justify-center rounded-lg",
                      day === today() && "ring-1 ring-ring",
                      logged && "bg-sage-soft",
                    )}
                  >
                    {day ? (
                      <>
                        <span aria-hidden="true">{Number(day.slice(8))}</span>
                        <span className="sr-only">
                          {day}
                          {logged ? ", logged session" : ""}
                          {planned ? ", planned session" : ""}
                          {day === today() ? ", today" : ""}
                        </span>
                      </>
                    ) : (
                      ""
                    )}
                    {planned ? (
                      <span aria-hidden="true" className="size-1 rounded-full bg-wood" />
                    ) : null}
                  </span>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted">Shaded = logged session · dot = planned</p>
          </div>
          <div className={cn(card, "grid grid-cols-2 gap-2")}>
            <label className="text-xs text-muted">
              Date
              <input
                type="date"
                className={field}
                value={plan.date}
                onChange={(e) => setPlan({ ...plan, date: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted">
              Time
              <input
                type="time"
                className={field}
                value={plan.time}
                onChange={(e) => setPlan({ ...plan, time: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted">
              Title
              <input
                className={field}
                value={plan.title}
                onChange={(e) => setPlan({ ...plan, title: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted">
              Venue
              <select
                className={field}
                value={plan.venue}
                onChange={(e) => setPlan({ ...plan, venue: e.target.value })}
              >
                {venueNames.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <Button
              variant="outline"
              disabled={!plan.date}
              onClick={() =>
                addItem("planned", { ...plan, venue: plan.venue || venueNames[0] || "" })
              }
            >
              Add plan
            </Button>
            <Button
              variant="outline"
              disabled={!data.planned.length}
              onClick={() =>
                downloadText("wander-plan.ics", buildIcs(data.planned), "text/calendar")
              }
            >
              Export .ics
            </Button>
          </div>
          {data.planned.map((r) =>
            editPlan?.id === r.id ? (
              <div key={r.id} className={cn(card, "grid grid-cols-2 gap-2")}>
                <label className="text-xs text-muted">
                  Date
                  <input
                    type="date"
                    className={field}
                    value={editPlan.date}
                    onChange={(e) => setEditPlan({ ...editPlan, date: e.target.value })}
                  />
                </label>
                <label className="text-xs text-muted">
                  Time
                  <input
                    type="time"
                    className={field}
                    value={editPlan.time}
                    onChange={(e) => setEditPlan({ ...editPlan, time: e.target.value })}
                  />
                </label>
                <label className="text-xs text-muted">
                  Title
                  <input
                    className={field}
                    value={editPlan.title}
                    onChange={(e) => setEditPlan({ ...editPlan, title: e.target.value })}
                  />
                </label>
                <label className="text-xs text-muted">
                  Venue
                  <select
                    className={field}
                    value={editPlan.venue}
                    onChange={(e) => setEditPlan({ ...editPlan, venue: e.target.value })}
                  >
                    {[...new Set([...venueNames, r.venue].filter(Boolean))].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <Button
                  size="sm"
                  disabled={!editPlan.date}
                  onClick={() => {
                    updateItem("planned", r.id, {
                      date: editPlan.date,
                      time: editPlan.time,
                      title: editPlan.title,
                      venue: editPlan.venue,
                    });
                    setEditPlan(null);
                  }}
                >
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditPlan(null)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div
                key={r.id}
                className={cn(card, "flex items-center justify-between gap-2 text-sm")}
              >
                <span>
                  {r.date} {r.time} · {r.title} · {r.venue}
                </span>
                <RowActions
                  onEdit={() => setEditPlan({ ...r })}
                  onRemove={() => removeItem("planned", r.id)}
                />
              </div>
            ),
          )}
        </Section>

        <Section id="gear" title="Owned gear">
          <div className={cn(card, "grid grid-cols-2 gap-2")}>
            <label className="col-span-2 text-xs text-muted">
              Item
              <input
                className={field}
                value={g.name}
                onChange={(e) => setG({ ...g, name: e.target.value })}
                placeholder="e.g. infrared back pad"
              />
            </label>
            <label className="text-xs text-muted">
              Date
              <input
                type="date"
                className={field}
                value={g.date}
                onChange={(e) => setG({ ...g, date: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted">
              Price ($)
              <input
                type="number"
                inputMode="decimal"
                className={field}
                value={g.price}
                onChange={(e) => setG({ ...g, price: e.target.value })}
              />
            </label>
            <Button
              className="col-span-2"
              variant="outline"
              disabled={!g.name.trim()}
              onClick={() => {
                addItem("gear", {
                  name: g.name.trim(),
                  date: g.date,
                  price: Number(g.price) || 0,
                  source: "Manual",
                });
                setG({ ...g, name: "", price: "" });
              }}
            >
              Add item
            </Button>
            <label className="col-span-2 text-xs text-muted">
              Or paste an order CSV (only item name, date, and price are kept)
              <textarea
                className="mt-1 h-24 w-full rounded-xl bg-surface p-3 text-xs shadow-[var(--shadow-border)]"
                value={csv}
                onChange={(e) => setCsv(e.target.value)}
                placeholder={'Order Date,Title,Item Total\n2026-03-02,"Infrared back pad",89.99'}
              />
            </label>
            <Button
              className="col-span-2"
              variant="outline"
              disabled={!csv.trim()}
              onClick={() => {
                let rows;
                try {
                  rows = parseGearCsv(csv);
                } catch (error) {
                  if (!(error instanceof GearCsvParseError)) throw error;
                  setCsvMsg(`Invalid CSV: ${error.message}`);
                  return;
                }
                update((d) => ({
                  ...d,
                  gear: [...rows.map((r) => ({ id: uid(), ...r })), ...d.gear],
                }));
                setCsvMsg(
                  rows.length
                    ? `Added ${rows.length} item${rows.length === 1 ? "" : "s"}.`
                    : "No rows found — check the header row.",
                );
                if (rows.length) setCsv("");
              }}
            >
              Import CSV
            </Button>
            {csvMsg ? <p className="col-span-2 text-xs text-muted">{csvMsg}</p> : null}
          </div>
          {data.gear.map((r) =>
            editGear?.id === r.id ? (
              <div key={r.id} className={cn(card, "grid grid-cols-2 gap-2")}>
                <label className="col-span-2 text-xs text-muted">
                  Item
                  <input
                    className={field}
                    value={editGear.name}
                    onChange={(e) => setEditGear({ ...editGear, name: e.target.value })}
                  />
                </label>
                <label className="text-xs text-muted">
                  Date
                  <input
                    type="date"
                    className={field}
                    value={editGear.date}
                    onChange={(e) => setEditGear({ ...editGear, date: e.target.value })}
                  />
                </label>
                <label className="text-xs text-muted">
                  Price ($)
                  <input
                    type="number"
                    inputMode="decimal"
                    className={field}
                    value={editGear.price}
                    onChange={(e) => setEditGear({ ...editGear, price: e.target.value })}
                  />
                </label>
                <Button
                  size="sm"
                  disabled={!editGear.name.trim()}
                  onClick={() => {
                    updateItem("gear", r.id, {
                      name: editGear.name.trim(),
                      date: editGear.date,
                      price: Number(editGear.price) || 0,
                    });
                    setEditGear(null);
                  }}
                >
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditGear(null)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div
                key={r.id}
                className={cn(card, "flex items-center justify-between gap-2 text-sm")}
              >
                <span className="min-w-0 truncate">
                  {r.name} · {r.date || "no date"}
                  {r.price ? ` · ${money(r.price)}` : ""} · {r.source}
                </span>
                <RowActions
                  onEdit={() =>
                    setEditGear({
                      id: r.id,
                      name: r.name,
                      date: r.date,
                      price: r.price ? String(r.price) : "",
                    })
                  }
                  onRemove={() => removeItem("gear", r.id)}
                />
              </div>
            ),
          )}
        </Section>

        <Section id="hsa" title={`HSA spend · ${year}`}>
          <div className={cn(card, "grid grid-cols-2 gap-2")}>
            <p className="col-span-2 text-sm">
              <b>{money(hsaTotal)}</b> of {money(data.hsaTarget)} this year
            </p>
            <div className="col-span-2 h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full bg-sage" style={{ width: `${hsaPct}%` }} />
            </div>
            <label className="text-xs text-muted">
              Yearly target ($)
              <input
                type="number"
                inputMode="decimal"
                className={field}
                value={hsaTargetDraft}
                onChange={(e) => setHsaTargetDraft(e.target.value)}
                onBlur={commitHsaTarget}
              />
            </label>
            <label className="text-xs text-muted">
              Date
              <input
                type="date"
                className={field}
                value={h.date}
                onChange={(e) => setH({ ...h, date: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted">
              Amount ($)
              <input
                type="number"
                inputMode="decimal"
                className={field}
                value={h.amount}
                onChange={(e) => setH({ ...h, amount: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted">
              Category
              <select
                className={field}
                value={h.category}
                onChange={(e) => setH({ ...h, category: e.target.value })}
              >
                {HSA_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <Button
              className="col-span-2"
              variant="outline"
              disabled={!h.date || !(Number(h.amount) > 0)}
              onClick={() => {
                addItem("hsa", {
                  date: h.date,
                  amount: Number(h.amount),
                  category: h.category,
                });
                setH({ ...h, amount: "" });
              }}
            >
              Add spend
            </Button>
            <p className="col-span-2 text-xs text-muted">
              Amounts, dates, and categories only. Check eligibility with your plan.
            </p>
          </div>
          {data.hsa.map((r) =>
            editHsa?.id === r.id ? (
              <div key={r.id} className={cn(card, "grid grid-cols-2 gap-2")}>
                <label className="text-xs text-muted">
                  Date
                  <input
                    type="date"
                    className={field}
                    value={editHsa.date}
                    onChange={(e) => setEditHsa({ ...editHsa, date: e.target.value })}
                  />
                </label>
                <label className="text-xs text-muted">
                  Amount ($)
                  <input
                    type="number"
                    inputMode="decimal"
                    className={field}
                    value={editHsa.amount}
                    onChange={(e) => setEditHsa({ ...editHsa, amount: e.target.value })}
                  />
                </label>
                <label className="col-span-2 text-xs text-muted">
                  Category
                  <select
                    className={field}
                    value={editHsa.category}
                    onChange={(e) => setEditHsa({ ...editHsa, category: e.target.value })}
                  >
                    {[...new Set([...HSA_CATEGORIES, r.category])].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <Button
                  size="sm"
                  disabled={!editHsa.date || !(Number(editHsa.amount) > 0)}
                  onClick={() => {
                    updateItem("hsa", r.id, {
                      date: editHsa.date,
                      amount: Number(editHsa.amount),
                      category: editHsa.category,
                    });
                    setEditHsa(null);
                  }}
                >
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditHsa(null)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div
                key={r.id}
                className={cn(card, "flex items-center justify-between gap-2 text-sm")}
              >
                <span>
                  {r.date} · {money(r.amount)} · {r.category}
                </span>
                <RowActions
                  onEdit={() =>
                    setEditHsa({
                      id: r.id,
                      date: r.date,
                      amount: String(r.amount),
                      category: r.category,
                    })
                  }
                  onRemove={() => removeItem("hsa", r.id)}
                />
              </div>
            ),
          )}
        </Section>

        <Section id="credits" title="Credits">
          <div className={card}>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-muted">
                Pack label
                <input
                  className={field}
                  value={creditsDraft.label}
                  onChange={(e) => setCreditsDraft({ ...creditsDraft, label: e.target.value })}
                  onBlur={commitCreditsSettings}
                />
              </label>
              <label className="text-xs text-muted">
                Pack size
                <input
                  type="number"
                  inputMode="numeric"
                  className={field}
                  value={creditsDraft.total}
                  onChange={(e) => setCreditsDraft({ ...creditsDraft, total: e.target.value })}
                  onBlur={commitCreditsSettings}
                />
              </label>
            </div>
            <p className="mt-2 text-sm">
              <b>{data.credits.used.length}</b> used · <b>{left}</b> left of {data.credits.total}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={left === 0}
                onClick={() =>
                  update((d) => ({
                    ...d,
                    credits: {
                      ...d.credits,
                      used: [...d.credits.used, { id: uid(), date: today() }],
                    },
                  }))
                }
              >
                Use one today
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!data.credits.used.length}
                onClick={() =>
                  update((d) => ({
                    ...d,
                    credits: { ...d.credits, used: d.credits.used.slice(0, -1) },
                  }))
                }
              >
                Undo last
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!data.credits.used.length}
                onClick={() =>
                  update((d) => ({
                    ...d,
                    credits: { ...d.credits, used: [] },
                  }))
                }
              >
                Reset pack
              </Button>
            </div>
            {data.credits.used.length ? (
              <p className="mt-2 text-xs text-muted">
                Used on: {data.credits.used.map((u) => u.date).join(", ")}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-muted">Counts and dates only.</p>
          </div>
        </Section>

        <Section id="venues" title="Venues">
          <p className="text-xs text-muted">
            Book through each venue’s own site or app. Names only — no affiliation.
          </p>
          {VENUES.filter((v) => v.id !== "home").map((v) => (
            <div key={v.id} className={cn(card, "flex items-center justify-between text-sm")}>
              <span className="font-medium">{v.name}</span>
              {v.url ? (
                <a href={v.url} target="_blank" rel="noreferrer" className="text-xs underline">
                  Open site
                </a>
              ) : (
                <span className="text-xs text-muted">Use their app</span>
              )}
            </div>
          ))}
        </Section>

        <Section id="data" title="Local data & privacy">
          <div className={cn(card, "flex flex-col gap-2")}>
            {status === "loading" ? (
              <p className="text-xs text-muted">Loading…</p>
            ) : status === "error" && persistenceError ? (
              <p role="status" className="text-xs font-medium text-wood">
                Unsaved — kept in memory only. {persistenceError.message}
              </p>
            ) : (
              <p className="text-xs text-muted">
                Saved in this browser only. Nothing is sent to a server.
                {savedTime ? ` Last saved at ${savedTime}.` : ""}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const ok = saveNow();
                  setDataMsg(
                    ok
                      ? "Saved to browser storage."
                      : "Could not save to browser storage — export a JSON backup.",
                  );
                }}
              >
                Save now
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  downloadText("wander-personal-backup.json", exportBackup(), "application/json");
                  setDataMsg("Exported sanitized JSON backup.");
                }}
              >
                Export JSON
              </Button>
              <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
                Import JSON
              </Button>
              <select
                aria-label="Import mode"
                className="h-10 rounded-xl bg-surface-2 px-3 text-xs"
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as "merge" | "replace")}
              >
                <option value="merge">Merge on import</option>
                <option value="replace">Replace on import</option>
              </select>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  const text = await file.text();
                  const result = importBackup(text, importMode);
                  if (!result.ok) {
                    setDataMsg(result.error);
                  } else {
                    setDataMsg(
                      result.persisted
                        ? `Imported backup (${result.itemCount} total record${result.itemCount === 1 ? "" : "s"}).`
                        : `Imported into memory (${result.itemCount} record${result.itemCount === 1 ? "" : "s"}), but browser storage could not save it.`,
                    );
                  }
                }}
              />
            </div>
            {dataMsg ? <p className="text-xs text-muted">{dataMsg}</p> : null}
            <p className="text-xs leading-relaxed text-muted">
              Only counts, dates, generic labels, and amounts are stored. Emails, phone numbers,
              URLs, and card/account numbers are automatically redacted. Avoid saving personal,
              customer, or vendor data on a shared browser.
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => {
                if (window.confirm("Clear all personal data on this device?")) {
                  clearAll();
                  setDataMsg("Cleared local data on this device.");
                }
              }}
            >
              Clear my data on this device
            </Button>
          </div>
          <Link to="/" className="mt-2 text-center text-sm text-muted underline">
            Home
          </Link>
        </Section>
      </div>
    </Shell>
  );
}
