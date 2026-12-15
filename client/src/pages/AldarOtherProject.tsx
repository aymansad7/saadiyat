/**
 * /aldar-other/:project   (MASTER ONLY)
 */
import { useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { Building2, ArrowRight, Sparkles, Lock, FileText } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import MasterGate from "@/components/MasterGate";
import { trpc } from "@/lib/trpc";
import { AldarStatusPills } from "@/components/AldarStatusPills";
import { fmtAed } from "@/data/aldar/format";
import { CANOPIES_SANCTUARY } from "@/data/canopiesSanctuary";

function Inner() {
  const { project: slug } = useParams<{ project: string }>();
  const [liveOnly, setLiveOnly] = useState(false);

  const project = trpc.aldarOther.getProject.useQuery(
    { slug: slug ?? "" },
    { enabled: !!slug },
  );

  const buildings = useMemo(() => {
    const all = project.data?.buildings ?? [];
    if (liveOnly) return all.filter(b => b.live_count > 0);
    return all;
  }, [project.data, liveOnly]);

  const totalLive = useMemo(
    () => (project.data?.buildings ?? []).reduce((s, b) => s + b.live_count, 0),
    [project.data],
  );

  const location = project.data?.area === "dubai" ? "Dubai" : "Other";
  const sourceOrdered = project.data?.source_order === "api";
  const communityName = project.data?.community_name ?? project.data?.name;

  // Aggregate project-level breakdown by summing buildings
  const projectBreakdown = useMemo(() => {
    const acc = {
      available: 0,
      new: 0,
      booked: 0,
      blocked: 0,
      reserved: 0,
      sold: 0,
      other: 0,
      total: 0,
    };
    for (const b of project.data?.buildings ?? []) {
      acc.available += b.breakdown.available;
      acc.new += b.breakdown.new;
      acc.booked += b.breakdown.booked;
      acc.blocked += b.breakdown.blocked;
      acc.reserved += b.breakdown.reserved;
      acc.sold += b.breakdown.sold;
      acc.other += b.breakdown.other;
      acc.total += b.breakdown.total;
    }
    return acc;
  }, [project.data]);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader
        subTitle={
          project.data ? `Aldar · ${location} · ${project.data.name}` : "Aldar · Other"
        }
        back={{ href: "/aldar-other", label: "All Other projects" }}
      />
      <section className="border-b border-border bg-card/40">
        <div className="container py-8 sm:py-10">
          <div className="flex items-center gap-2 mb-2 text-[0.7rem] uppercase tracking-[0.22em] font-mono text-rose-600 dark:text-rose-300">
            <Lock className="h-3.5 w-3.5" />
            Master-only · Aldar · {location}
          </div>
          <h1 className="font-display text-4xl sm:text-[3rem] leading-tight text-foreground">
            {project.isLoading ? <Skeleton className="h-10 w-72" /> : project.data?.name}
          </h1>
          {project.data && (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[0.78rem] font-mono uppercase tracking-[0.18em] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5" />
                  {project.data.building_count} {sourceOrdered ? "phase" : "buildings"}
                </span>
                <span>·</span>
                <span className="num-display">{project.data.unit_count} units</span>
              </div>
              <div className="mt-4">
              <AldarStatusPills breakdown={projectBreakdown} size="sm" />
              {sourceOrdered && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Aldar source status is separate from NAS resale availability. Units retain their official API order within each phase.
                </p>
              )}
              {project.data.slug === "the-grounds" && project.data.buildings.every(b => b.price_min == null) && (
                <p className="mt-3 rounded-md border border-sky-500/25 bg-sky-500/5 p-3 text-sm text-foreground">
                  Selling prices are not published in the current public Aldar API. The source returns request-callback details only; the AED 100,000 reservation amount is not a selling price.
                </p>
              )}
              </div>
              {project.data.published_starting_prices && (
                <div className="mt-5 rounded-md border border-sky-500/25 bg-sky-500/5 p-4">
                  <p className="text-[0.68rem] font-mono uppercase tracking-[0.18em] text-sky-800 dark:text-sky-200">
                    {project.data.published_starting_prices.label}
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3 text-sm text-foreground">
                    {project.data.published_starting_prices.prices.map(price => (
                      <div key={price.unit_type} className="rounded border border-border/70 bg-background/50 px-3 py-2">
                        <div>{price.unit_type}</div>
                        <div className="mt-1 font-semibold num-display">From AED {(price.starting_price_aed / 1_000_000).toFixed(1)}M</div>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Payment plan: {project.data.published_starting_prices.payment_plan}. These are project starting prices by home type, not prices for NC/ND individual units.
                  </p>
                </div>
              )}
              {(slug === "the-canopies" || slug === CANOPIES_SANCTUARY.slug) && (
                <div className="mt-5 rounded-md border border-primary/25 bg-background/60 p-4 sm:p-5">
                  <p className="text-[0.68rem] font-mono uppercase tracking-[0.18em] text-muted-foreground">
                    {CANOPIES_SANCTUARY.location} · New phase
                  </p>
                  <h2 className="mt-2 font-display text-2xl text-foreground">{CANOPIES_SANCTUARY.name}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {CANOPIES_SANCTUARY.homeTypes}. A separate release from the original Canopies buildings.
                  </p>
                  {slug === CANOPIES_SANCTUARY.slug && (
                    <p className="mt-3 rounded border border-sky-500/25 bg-sky-500/5 p-3 text-sm leading-6 text-foreground">
                      These {project.data.unit_count} cards represent the exact units currently published by World of Aldar, not a confirmed full-release total.
                      New is Aldar’s launch label, not confirmed availability. AED 1 placeholders are excluded; an unpublished price is not a sale or sold-out signal.
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm" className="gap-1.5">
                      <a href={CANOPIES_SANCTUARY.brochure} target="_blank" rel="noopener noreferrer">
                        <FileText className="h-3.5 w-3.5" /> Open Sanctuary brochure
                      </a>
                    </Button>
                    {slug === "the-canopies" && (
                      <Button asChild variant="outline" size="sm" className="gap-1.5">
                        <Link href={`/aldar-other/${CANOPIES_SANCTUARY.slug}`}>
                          View Sanctuary <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    )}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">{CANOPIES_SANCTUARY.documentScope}</p>
                </div>
              )}
              {slug === "the-sustainable-city-yas-island" && (
                <div className="mt-4">
                  <Button asChild variant="outline" size="sm" className="gap-1.5 border-primary/30 text-primary hover:bg-primary/10">
                    <a href="/manus-storage/The_Sustainable_City_Yas_Island_91d99404.pdf" target="_blank" rel="noopener noreferrer">
                      <FileText className="h-3.5 w-3.5" />
                      Open Brochure
                    </a>
                  </Button>
                </div>
              )}
              <div className="mt-5">
                <label className="inline-flex items-center gap-2 text-sm">
                  <Switch checked={liveOnly} onCheckedChange={setLiveOnly} />
                  <span className="text-muted-foreground">
                    Source-active only ({totalLive})
                  </span>
                </label>
              </div>
            </>
          )}
        </div>
      </section>

      <section className="container py-8 sm:py-10">
        {project.isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-40 rounded-md" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {buildings.map(b => (
              <Link
                key={b.slug}
                href={`/aldar-other/${slug}/${b.slug}`}
                className="group block rounded-md border border-border bg-card overflow-hidden hover:border-primary/60 transition-colors"
              >
                <div className="p-5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 text-[0.65rem] uppercase tracking-[0.22em] font-mono text-rose-600 dark:text-rose-300">
                      <Building2 className="h-3 w-3" /> {sourceOrdered ? "Phase" : "Building"}
                    </div>
                    {b.breakdown.available > 0 ? (
                      <span className="text-[0.65rem] font-mono uppercase tracking-[0.18em] border border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-sm">
                        {b.breakdown.available} {sourceOrdered ? "source available" : "available"}
                      </span>
                    ) : b.live_count > 0 ? (
                      <span className="text-[0.65rem] font-mono uppercase tracking-[0.18em] border border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300 px-2 py-0.5 rounded-sm">
                        {b.live_count} source active
                      </span>
                    ) : (
                      <span className="text-[0.65rem] font-mono uppercase tracking-[0.18em] border border-border bg-muted text-muted-foreground px-2 py-0.5 rounded-sm">
                        Availability not confirmed
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-xl text-foreground group-hover:text-primary transition-colors">
                    {sourceOrdered ? `${communityName} > ${b.name}` : b.name}
                  </h2>
                  <div className="mt-2 text-[0.72rem] font-mono uppercase tracking-[0.18em] text-muted-foreground num-display">
                    {b.unit_count} units
                  </div>
                  {b.source_phase_page_published === false && (
                    <div className="mt-2 text-xs text-amber-700 dark:text-amber-300">Source data published · official phase page not yet published</div>
                  )}
                  {(b.price_min != null || b.price_max != null) && (
                    <div className="mt-3 text-sm text-foreground num-display">
                      <span className="mr-2 text-[0.65rem] font-mono uppercase tracking-[0.18em] text-muted-foreground">Documented price</span>
                      {b.price_min != null && b.price_max != null
                        ? b.price_min === b.price_max
                          ? `AED ${fmtAed(b.price_min)}`
                          : `AED ${fmtAed(b.price_min)} – ${fmtAed(b.price_max)}`
                        : b.price_min != null
                          ? `AED ${fmtAed(b.price_min)}`
                          : `AED ${fmtAed(b.price_max!)}`}
                    </div>
                  )}
                  <div className="mt-3 pt-3 border-t border-border/60">
                    <AldarStatusPills breakdown={b.breakdown} size="xs" />
                  </div>
                  <div className="mt-3 flex items-center justify-end text-[0.72rem] font-mono uppercase tracking-[0.18em] text-primary">
                    View units <ArrowRight className="ml-1 h-3 w-3" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
        {!project.isLoading && buildings.length === 0 && (
          <div className="text-center text-muted-foreground py-10">
            No buildings match your filter.
          </div>
        )}
      </section>
    </div>
  );
}

export default function AldarOtherProject() {
  return (
    <MasterGate>
      <Inner />
    </MasterGate>
  );
}
