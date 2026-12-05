/** Personal 0.3 alpha dashboard: plain logs and bookkeeping, all kept on this device. No health guidance (docs/HEALTH.md). */
import { useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { HealthNotice } from "@/components/health-notice";
import { SPEND_CATEGORIES, VENUES } from "@/lib/personal/config";
import {
  buildIcs,
  costPerVisit,
  creditsLeft,
  GearCsvParseError,
  hsaYearTotal,
  monthGrid,
  monthKey,
  parseGearCsv,
  uid,
  visitsByMonth,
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

function Del({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="text-xs text-muted underline">
      Remove
    </button>
  );
}

function MePage() {
  const { data, update, status, persistenceError, saveNow, exportBackup, importBackup, clearAll } =
    usePersonal();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [dataMsg, setDataMsg] = useState("");
  const venueNames = VENUES.map((v) => v.name);

  // Session form
  const [s, setS] = useState({ date: today(), venue: venueNames[0] ?? "" });

  // Device log form
  const [p, setP] = useState({ date: today(), device: "", note: "" });

  // Planned + calendar
  const now = new Date();
  const [cal, setCal] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [plan, setPlan] = useState({
    date: today(),
    time: "09:00",
    title: "Session",
    venue: venueNames[0] ?? "",
  });
  const grid = useMemo(() => monthGrid(cal.y, cal.m), [cal]);

  // Gear
  const [g, setG] = useState({ name: "", date: today(), price: "" });
  const [csv, setCsv] = useState("");
  const [csvMsg, setCsvMsg] = useState("");

  // HSA
  const [h, setH] = useState({
    date: today(),
    amount: "",
    category: SPEND_CATEGORIES[0] as string,
  });
  const year = now.getFullYear();
  const hsaTotal = hsaYearTotal(data.hsa, year);
  const hsaPct =
    data.hsaTarget > 0 ? Math.min(100, Math.round((hsaTotal / data.hsaTarget) * 100)) : 0;

  const mem = data.membership;
  const visits = visitsByMonth(data.sessions, mem.venueName);
  const thisMonth = visits.find(([k]) => k === monthKey(today()))?.[1] ?? 0;
  const cpv = costPerVisit(mem.monthlyPrice, thisMonth);
  const left = creditsLeft(data.credits.total, data.credits.used);

  return (
    <Shell>
      <div className="px-5 pt-6 pb-8">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          Personal · 0.3 alpha
        </p>
        <h1 className="font-display text-3xl leading-tight text-wood">My sessions</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          A personal log. Everything stays in this browser on this device. Book through each venue’s
          own site or app.
        </p>
        <HealthNotice compact className="mt-3" />

        <nav className="mt-4 flex flex-wrap gap-2 text-xs">
          {[
            ["log", "Log"],
            ["membership", "Membership"],
            ["devices", "Devices"],
            ["calendar", "Calendar"],
            ["gear", "Gear"],
            ["hsa", "HSA"],
            ["credits", "Credits"],
            ["venues", "Venues"],
          ].map(([id, label]) => (
            <a key={id} href={`#${id}`} className="rounded-full bg-surface-2 px-3 py-1.5">
              {label}
            </a>
          ))}
        </nav>

        <Section id="log" title="Session log">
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
            <Button
              className="col-span-2"
              onClick={() =>
                update((d) => ({ ...d, sessions: [{ id: uid(), ...s }, ...d.sessions] }))
              }
            >
              Log session
            </Button>
          </div>
          {data.sessions.map((r) => (
            <div key={r.id} className={cn(card, "flex items-center justify-between text-sm")}>
              <span>
                {r.date} · {r.venue}
              </span>
              <Del
                onClick={() =>
                  update((d) => ({ ...d, sessions: d.sessions.filter((x) => x.id !== r.id) }))
                }
              />
            </div>
          ))}
        </Section>

        <Section id="membership" title="Membership">
          <div className={cn(card, "grid grid-cols-2 gap-2")}>
            <p className="col-span-2 font-medium">{mem.label}</p>
            <label className="text-xs text-muted">
              Venue name
              <input
                className={field}
                value={mem.venueName}
                onChange={(e) =>
                  update((d) => ({
                    ...d,
                    membership: { ...d.membership, venueName: e.target.value },
                  }))
                }
              />
            </label>
            <label className="text-xs text-muted">
              Monthly price ($)
              <input
                type="number"
                inputMode="decimal"
                className={field}
                value={mem.monthlyPrice || ""}
                placeholder="0"
                onChange={(e) =>
                  update((d) => ({
                    ...d,
                    membership: { ...d.membership, monthlyPrice: Number(e.target.value) },
                  }))
                }
              />
            </label>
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
                    {costPerVisit(mem.monthlyPrice, n) !== null
                      ? ` · ${money(costPerVisit(mem.monthlyPrice, n)!)} each`
                      : ""}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="col-span-2 text-xs text-muted">
              Visits come from the session log entries at this venue.
            </p>
          </div>
        </Section>

        <Section id="devices" title="Devices">
          <div className={cn(card, "grid grid-cols-2 gap-2")}>
            <p className="col-span-2 text-xs text-muted">
              A note of when you used a device you own. Follow the manufacturer’s manual and safety
              instructions, and ask a professional if unsure.
            </p>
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
              <input
                className={field}
                value={p.device}
                onChange={(e) => setP({ ...p, device: e.target.value })}
              />
            </label>
            <label className="col-span-2 text-xs text-muted">
              Note
              <input
                className={field}
                value={p.note}
                onChange={(e) => setP({ ...p, note: e.target.value })}
              />
            </label>
            <Button
              className="col-span-2"
              variant="sage"
              disabled={!p.device.trim()}
              onClick={() => {
                update((d) => ({
                  ...d,
                  devices: [{ id: uid(), ...p, device: p.device.trim() }, ...d.devices],
                }));
                setP({ ...p, note: "" });
              }}
            >
              Add to log
            </Button>
          </div>
          {data.devices.map((r) => (
            <div key={r.id} className={cn(card, "flex items-center justify-between text-sm")}>
              <span>
                {r.date} · {r.device}
                {r.note ? ` · ${r.note}` : ""}
              </span>
              <Del
                onClick={() =>
                  update((d) => ({ ...d, devices: d.devices.filter((x) => x.id !== r.id) }))
                }
              />
            </div>
          ))}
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
                    {day ? Number(day.slice(8)) : ""}
                    {planned ? <span className="size-1 rounded-full bg-wood" /> : null}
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
              onClick={() =>
                update((d) => ({
                  ...d,
                  planned: [...d.planned, { id: uid(), ...plan }].sort((a, b) =>
                    a.date.localeCompare(b.date),
                  ),
                }))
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
          {data.planned.map((r) => (
            <div key={r.id} className={cn(card, "flex items-center justify-between text-sm")}>
              <span>
                {r.date} {r.time} · {r.title} · {r.venue}
              </span>
              <Del
                onClick={() =>
                  update((d) => ({ ...d, planned: d.planned.filter((x) => x.id !== r.id) }))
                }
              />
            </div>
          ))}
        </Section>

        <Section id="gear" title="Owned gear">
          <div className={cn(card, "grid grid-cols-2 gap-2")}>
            <label className="col-span-2 text-xs text-muted">
              Item
              <input
                className={field}
                value={g.name}
                onChange={(e) => setG({ ...g, name: e.target.value })}
                placeholder="Item name"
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
                update((d) => ({
                  ...d,
                  gear: [
                    {
                      id: uid(),
                      name: g.name.trim(),
                      date: g.date,
                      price: Number(g.price) || 0,
                      source: "Manual",
                    },
                    ...d.gear,
                  ],
                }));
                setG({ ...g, name: "", price: "" });
              }}
            >
              Add item
            </Button>
            <label className="col-span-2 text-xs text-muted">
              Or paste an order CSV (header row with a title/product name column)
              <textarea
                className="mt-1 h-24 w-full rounded-xl bg-surface p-3 text-xs shadow-[var(--shadow-border)]"
                value={csv}
                onChange={(e) => setCsv(e.target.value)}
                placeholder={'Order Date,Title,Item Total\n2026-03-02,"Towel set",24.99'}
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
                  setCsvMsg(
                    error instanceof GearCsvParseError ? error.message : "Could not parse CSV.",
                  );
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
          {data.gear.map((r) => (
            <div key={r.id} className={cn(card, "flex items-center justify-between gap-2 text-sm")}>
              <span className="min-w-0 truncate">
                {r.name} · {r.date || "no date"}
                {r.price ? ` · ${money(r.price)}` : ""} · {r.source}
              </span>
              <Del
                onClick={() => update((d) => ({ ...d, gear: d.gear.filter((x) => x.id !== r.id) }))}
              />
            </div>
          ))}
        </Section>

        <Section id="hsa" title={`HSA spend · ${year}`}>
          <div className={cn(card, "grid grid-cols-2 gap-2")}>
            <p className="col-span-2 text-sm">
              <b>{money(hsaTotal)}</b>
              {data.hsaTarget > 0 ? ` of ${money(data.hsaTarget)}` : ""} this year
            </p>
            {data.hsaTarget > 0 ? (
              <div className="col-span-2 h-2 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full bg-sage" style={{ width: `${hsaPct}%` }} />
              </div>
            ) : null}
            <label className="text-xs text-muted">
              Yearly target ($, optional)
              <input
                type="number"
                inputMode="decimal"
                className={field}
                value={data.hsaTarget || ""}
                onChange={(e) => update((d) => ({ ...d, hsaTarget: Number(e.target.value) || 0 }))}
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
                {SPEND_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <Button
              className="col-span-2"
              variant="outline"
              disabled={!(Number(h.amount) > 0)}
              onClick={() => {
                update((d) => ({
                  ...d,
                  hsa: [
                    { id: uid(), date: h.date, amount: Number(h.amount), category: h.category },
                    ...d.hsa,
                  ],
                }));
                setH({ ...h, amount: "" });
              }}
            >
              Add spend
            </Button>
            <p className="col-span-2 text-xs text-muted">
              Amounts, dates, and categories only. Wander does not decide what is eligible; ask your
              plan administrator or a tax professional.
            </p>
          </div>
          {data.hsa.map((r) => (
            <div key={r.id} className={cn(card, "flex items-center justify-between text-sm")}>
              <span>
                {r.date} · {money(r.amount)} · {r.category}
              </span>
              <Del
                onClick={() => update((d) => ({ ...d, hsa: d.hsa.filter((x) => x.id !== r.id) }))}
              />
            </div>
          ))}
        </Section>

        <Section id="credits" title="Credits">
          <div className={card}>
            <p className="font-medium">{data.credits.label}</p>
            <p className="mt-1 text-sm">
              <b>{data.credits.used.length}</b> used · <b>{left}</b> left of {data.credits.total}
            </p>
            <div className="mt-2 flex gap-2">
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

        <div className="mt-8 flex flex-col gap-2">
          <p role="status" className="text-xs text-muted">
            {status === "loading"
              ? "Loading…"
              : persistenceError
                ? `Unsaved — kept in memory only. ${persistenceError.message}`
                : "Saved in this browser only. Nothing is sent to a server."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setDataMsg(
                  saveNow()
                    ? "Saved to browser storage."
                    : "Could not save to browser storage — export a backup.",
                )
              }
            >
              Save now
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                downloadText("wander-personal-backup.json", exportBackup(), "application/json")
              }
            >
              Export JSON
            </Button>
            <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
              Import JSON
            </Button>
            <select
              aria-label="Import mode"
              value={importMode}
              onChange={(e) => setImportMode(e.target.value as "merge" | "replace")}
              className="h-10 rounded-xl bg-surface-2 px-3 text-xs"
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
                try {
                  const result = importBackup(await file.text(), importMode);
                  setDataMsg(
                    result.ok
                      ? result.persisted
                        ? `Imported ${result.itemCount} records.`
                        : "Imported into memory, but browser storage could not save it."
                      : result.error,
                  );
                } catch {
                  setDataMsg("Could not read the backup file.");
                }
              }}
            />
          </div>
          {dataMsg ? (
            <p role="status" className="text-xs text-muted">
              {dataMsg}
            </p>
          ) : null}
          <p className="text-xs text-muted">
            Sensitive identifiers in labels are redacted. Avoid saving personal data on a shared
            browser.
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (window.confirm("Clear all personal data on this device?")) clearAll();
            }}
          >
            Clear my data on this device
          </Button>
          <Link to="/" className="text-center text-sm text-muted underline">
            Home
          </Link>
        </div>
      </div>
    </Shell>
  );
}
