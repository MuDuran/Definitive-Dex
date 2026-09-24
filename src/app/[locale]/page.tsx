import { setRequestLocale, getTranslations } from "next-intl/server";
import type { PreviewPageProps } from "@/components/design-preview/context";
import { HomeMasthead } from "@/components/home/HomeMasthead";
import { SpecimenScreen } from "@/components/home/SpecimenScreen";
import { ToolPanel } from "@/components/home/ToolPanel";
import type { ToolDiagramKind } from "@/components/home/ToolDiagram";

/**
 * The Primedex Field Console (see docs/PRIMEDEX-HOME-REVAMP-PLAN.md).
 *
 * Server-rendered apart from the hero display: SpecimenScreen reads the
 * National Dex on the server and hands the client carousel one compact
 * string, and SpecimenArtwork stays client-side so remote artwork can fall
 * back to a drawn plate on error.
 *
 * The four TOOL destinations are fixed and permanent -- no rotation, nothing
 * hidden behind state -- so every tool is one activation away at any width.
 * (The hero display rotates; the navigation deliberately does not.)
 * `.home-console` scopes this page's ornament/motion CSS (globals.css)
 * so no other screen's rendering changes; `.design-preview` is kept because it
 * is what makes the page the opaque cream device the rest of the site uses.
 */

const TOOLS: {
  key: "pokemon" | "games" | "moves" | "weakness";
  href: string;
  kind: ToolDiagramKind;
}[] = [
  { key: "pokemon", href: "/pokedex", kind: "pokemon" },
  { key: "games", href: "/games", kind: "games" },
  { key: "moves", href: "/moves", kind: "moves" },
  { key: "weakness", href: "/type-chart?gen=9", kind: "weakness" }
];

export default async function HomePage({ params }: PreviewPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const p = await getTranslations("preview.homeHub");
  const shell = await getTranslations("preview.shell");
  const common = await getTranslations("common");

  return (
    <div className="home-console design-preview text-ink">
      <HomeMasthead
        locale={locale}
        brand={common("brand")}
        eyebrow={shell("fieldGuide")}
        languageLabel={shell("language")}
      />

      <div className="mx-auto max-w-6xl px-4 pb-12 pt-6 sm:px-8 sm:pb-16 sm:pt-10">
        {/* Hero: the promise on the left, the specimen display on the right.
            Single column until lg so the tool deck stays high on the page. */}
        <section className="grid items-center gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-10">
          <div>
            {/* The masthead already carries an eyebrow; at phone widths this
                second one only pushes the tool deck down, so it starts at sm. */}
            <p className="hidden text-[0.65rem] font-bold uppercase tracking-[0.22em] text-guide-shell sm:block sm:text-xs">
              {common("tagline")}
            </p>
            <h1 className="mt-3 text-balance text-3xl font-black leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              {p("title")}
            </h1>
            <p className="mt-4 max-w-xl text-pretty text-base leading-7 text-ink-muted">
              {p("subtitle")}
            </p>
            <span
              aria-hidden="true"
              className="home-vents mt-6 hidden h-4 w-28 opacity-50 sm:block"
            />
          </div>
          <SpecimenScreen />
        </section>

        <nav aria-label={p("toolsLabel")} className="mt-7 sm:mt-12">
          <ul className="grid gap-4 sm:grid-cols-2 sm:gap-5">
            {TOOLS.map((tool, i) => (
              <li key={tool.key} className="flex">
                <ToolPanel
                  href={tool.href}
                  kind={tool.kind}
                  title={p(`${tool.key}.title`)}
                  description={p(`${tool.key}.description`)}
                  open={p("open")}
                  index={i + 1}
                  emphasis={tool.key === "pokemon"}
                  badge={tool.key === "pokemon" ? p("startHere") : undefined}
                />
              </li>
            ))}
          </ul>
        </nav>

        <footer className="mt-10 border-t border-line pt-5 text-xs leading-5 text-ink-muted">
          <p>{common("footer")}</p>
        </footer>
      </div>
    </div>
  );
}
