import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { HealthNotice } from "@/components/health-notice";
import { displayPrice } from "@/lib/platform/rooms";
import { HOUSES } from "@/lib/platform/catalog";

export const Route = createFileRoute("/service/$slug")({
  component: ServicePage,
});

function ServicePage() {
  const { slug } = Route.useParams();
  const found = HOUSES.flatMap((h) => h.services.map((s) => ({ s, site: h.site }))).find(
    (x) => x.s.id === slug,
  );

  if (!found) {
    return (
      <Shell>
        <div className="px-5 pt-10">
          <h1 className="font-display text-3xl text-wood">Not in the catalog</h1>
          <Link to="/guide" className="mt-5 block">
            <Button className="w-full">Before you book</Button>
          </Link>
        </div>
      </Shell>
    );
  }

  const { s, site } = found;
  const price = s.listPrice ?? s.weekdayPrice;
  const providerUrl = s.source ? `https://${s.source}` : site.website;
  const providerHost = providerUrl.replace(/^https?:\/\//, "").split("/")[0];

  return (
    <Shell>
      <div className="px-5 pt-6 pb-8">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          {site.name} · {s.categoryKey}
        </p>
        <h1 className="font-display text-3xl leading-tight text-wood">{s.name}</h1>
        <p className="mt-2 text-sm text-muted">{s.blurb}</p>
        <p className="mt-3 font-display text-2xl tabular-nums text-wood">
          {displayPrice(price)}
          {s.durationMin ? ` · ${s.durationMin} min` : ""}
        </p>

        <HealthNotice className="mt-5" />

        <h2 className="mt-6 text-xs font-medium uppercase tracking-wide text-muted">
          The provider&rsquo;s own information
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Read what {site.name} says about this service, or ask them, before you book.
        </p>
        <a
          href={providerUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block text-sm underline decoration-border"
        >
          {providerHost}
        </a>

        <Link to="/book" className="mt-6 block">
          <Button size="lg" className="w-full">
            Hold this
          </Button>
        </Link>
      </div>
    </Shell>
  );
}
