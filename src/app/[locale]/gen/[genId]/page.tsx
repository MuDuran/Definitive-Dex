import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { DexGrid, type DexGridFormInfo, type ExclusivityStatus } from "@/components/DexGrid";
import { DexTabs } from "@/components/DexTabs";
import { TmList } from "@/components/gen/TmList";
import { movesForGame, zaMovesForGame } from "@/lib/moves";
import { typesForGen } from "@/lib/type-chart";
import { GENERATIONS, resolveGame, gameQuery, type Generation, type Game } from "@/lib/games";
import { POKEDEX_REGION_KEY, resolveDex, DEX_DATA, type PokedexId } from "@/lib/dex";
import { primaryFormForDexInGame, formData, formSpriteForGame, formLabel } from "@/lib/forms";
import { exclusivityForGame } from "@/lib/exclusives";
import { pokemonTypesForGen } from "@/lib/history";
import { spriteForGame } from "@/lib/sprites";

// M16-C review fix 9 (bundle size): resolves every entry's primary form
// (+ its form-aware types, sprite and label) HERE, on the server -- this
// page is a plain server component, so importing src/lib/forms.ts (the
// registry/dex-forms/mega-availability/gen6-9/citation-heavy data layer,
// ~575 KB uncompressed) costs nothing in the browser. DexGrid/PokemonCard
// receive only the small, per-species RESULT of that resolution as
// props, so they no longer need to import forms.ts themselves at all.
// M18-1 (grid-card fix): uses primaryFormForDexInGame, not the plain
// (game-blind) primaryFormForDex -- a per-dex primary computed without a
// `game` can never see a `slug: "base"` exclusion like fx-061 (Basculin's
// Red-Striped excluded from Ultra Moon specifically), so the bare
// primaryFormForDex call here kept defaulting Basculin's card to
// Red-Striped under Ultra Moon even after formsForGame/primaryFormForGame/
// resolveForm were all fixed. See src/lib/forms/registry.ts's
// primaryFormForDexInGame for the full rule.
function buildFormInfo(pokedex: PokedexId, game: Game, gen: number, locale: "en" | "pt"): Record<number, DexGridFormInfo> {
  const info: Record<number, DexGridFormInfo> = {};
  for (const entry of DEX_DATA[pokedex]) {
    const formSlug = primaryFormForDexInGame(entry.id, pokedex, game) ?? "base";
    const isForm = formSlug !== "base";
    const data = isForm ? formData(formSlug, game) : null;
    info[entry.id] = {
      formSlug,
      types: data ? data.types : pokemonTypesForGen(entry.id, gen, entry.types),
      label: isForm ? formLabel(formSlug, locale) : "",
      sprite: isForm ? (formSpriteForGame(formSlug, game) ?? spriteForGame(entry.id, game)) : spriteForGame(entry.id, game)
    };
  }
  return info;
}

// M17-C: per-entry species-level exclusivity STATUS for the arriving
// dex, resolved server-side against the entry's own PRIMARY form slug
// (per-entry, not species-wide) -- so a species whose primary form
// differs per game (Basculin's Galar card, C2) reports the status of
// the form actually shown on the card, matching the detail page's own
// per-form resolution. Only species with a non-null status are included
// (a plain Record, same shape/reasoning as buildFormInfo's hand-off:
// DexGrid/PokemonCard must never import src/lib/exclusives.ts or its
// data file themselves).
function buildExclusivity(pokedex: PokedexId, game: Game, formInfo: Record<number, DexGridFormInfo>): Record<number, ExclusivityStatus> {
  const map: Record<number, ExclusivityStatus> = {};
  for (const entry of DEX_DATA[pokedex]) {
    const formSlug = formInfo[entry.id]?.formSlug ?? "base";
    const status = exclusivityForGame(entry.id, game, formSlug)?.status;
    if (status) map[entry.id] = status;
  }
  return map;
}

// Regional dex page: the Pokédex grid, TM/HM table, and link cards to
// the moves catalog and type chart subpages.
export default async function GenPage(
  props: PageProps<"/[locale]/gen/[genId]">
) {
  const { locale, genId } = await props.params;
  const parsedGen = Number(genId);
  if (!(GENERATIONS as readonly number[]).includes(parsedGen)) {
    notFound();
  }
  const gen = parsedGen as Generation;
  setRequestLocale(locale);

  const search = await props.searchParams;
  const activeGame = resolveGame(gen, search.game);
  const activeDex = resolveDex(activeGame, search.dex);

  const t = await getTranslations();
  const dexFormInfo = buildFormInfo(activeDex, activeGame, gen, locale as "en" | "pt");

  const moveCount =
    activeGame.moveSchema === "real-time" ? zaMovesForGame(activeGame).length : movesForGame(activeGame).length;
  const typeCount = typesForGen(gen).length;

  const sections = [
    {
      title: t("nav.moves"),
      body: t(activeGame.moveSchema === "real-time" ? "genPage.movesDescRealTime" : "genPage.movesDesc", {
        count: moveCount,
        gen,
        game: t(`games.${activeGame.id}`)
      }),
      href: `/gen/${gen}/moves${gameQuery(activeGame)}`
    },
    {
      title: t("nav.typeChart"),
      body: t("genPage.typeChartDesc", { count: typeCount, gen }),
      href: `/gen/${gen}/type-chart${gameQuery(activeGame)}`
    }
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14">
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <p className="text-sm font-medium uppercase tracking-widest text-brand">
          {t(`home.gen.${gen}`)}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">
          {activeGame.pokedexes.length > 1
            ? t("dex.headingNamed", { name: t(`dex.names.${activeDex}`) })
            : t("dex.headingRegion", {
                region: t(`home.region.${POKEDEX_REGION_KEY[activeDex]}`)
              })}
        </h1>
        <p className="mt-3 text-ink-muted">
          {t("dex.gameSelected")}{" "}
          <strong className="text-ink">{t(`games.${activeGame.id}`)}</strong>
        </p>
      </div>

      <DexTabs />

      {/* M16-C: the "hisuiDex" caveat (this list shows base-form data)
          is retired -- DexGrid now renders each species' real PRIMARY
          form (sprite/types/label chip) for the arriving dex, per
          src/lib/forms.ts's primaryFormForDexInGame (M18-1: game-aware,
          formerly the plain primaryFormForDex), so the old banner would
          be actively wrong here (Hisuian Growlithe's card really does
          show Fire/Rock and a "Hisuian Form" chip, not base-form data). */}

      <DexGrid
        key={activeDex}
        gen={gen}
        pokedex={activeDex}
        game={activeGame}
        formInfo={dexFormInfo}
        exclusivity={buildExclusivity(activeDex, activeGame, dexFormInfo)}
      />

      <TmList game={activeGame} />

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {sections.map((s) => (
          <Link
            key={s.title}
            href={s.href}
            className="group rounded-2xl border border-line bg-surface p-6 shadow-sm transition-colors hover:border-line-strong"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-ink">{s.title}</h2>
              <span
                aria-hidden
                className="text-accent transition-transform group-hover:translate-x-1"
              >
                →
              </span>
            </div>
            <p className="mt-2 text-sm text-ink-faint">{s.body}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
