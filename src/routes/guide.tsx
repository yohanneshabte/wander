import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { HealthNotice } from "@/components/health-notice";
import { useHouse } from "@/lib/platform/store";

export const Route = createFileRoute("/guide")({ component: GuidePage });

function GuidePage() {
  const house = useHouse();
  const host = house.site.website.replace(/^https?:\/\//, "");
  return (
    <Shell>
      <div className="px-5 pt-6 pb-8">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          Before you book
        </p>
        <h1 className="font-display text-3xl leading-tight text-wood">Read this first</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Services are listed under the provider&rsquo;s own names. Wander does not verify,
          endorse, or describe what any of them do.
        </p>

        <HealthNotice className="mt-5" />

        <h2 className="mt-6 text-xs font-medium uppercase tracking-wide text-muted">
          The provider&rsquo;s own information
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          For what a service involves, who it is not suited to, and how to prepare, read{" "}
          {house.site.name}&rsquo;s own material or ask them directly.
        </p>
        <a
          href={house.site.website}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block text-sm underline decoration-border"
        >
          {host}
        </a>

        <Link to="/book" className="mt-6 block">
          <Button size="lg" className="w-full">
            Hold a room
          </Button>
        </Link>
      </div>
    </Shell>
  );
}
