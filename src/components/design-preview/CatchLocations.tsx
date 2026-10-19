import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { catchMapGeometry } from "@/lib/catch-map-regions";
import { catchMapAreaLabel, catchMapConditionLabel, catchMapNodeLabel, catchMapPokemonLabel } from "@/lib/catch-map-labels";
import { catchMapDetailMapHref, catchMapDetailVersionHref, catchMapSpeciesLocations } from "@/lib/catch-map-locations";
import type { CatchMapDataset, CatchMapGameId, CatchMapRegion } from "@/lib/catch-map-types";
import type { DexView } from "@/lib/dex-views";

type CatchLocationsProps = {
  locale: string;
  pokemonId: number;
  pokemonName: string;
  dataset?: CatchMapDataset;
  supportedGames: Array<{ id: CatchMapGameId; name: string }>;
  dex: string;
  view?: DexView;
};

const WILD_METHODS = new Set(["walk", "old-rod", "good-rod", "super-rod", "surf", "seaweed", "headbutt", "headbutt-low", "headbutt-normal", "headbutt-high", "rock-smash", "bug-contest", "honey-tree", "feebas-tile-fishing", "dark-grass", "grass-spots", "cave-spots", "bridge-spots", "super-rod-spots", "surf-spots", "hidden-grotto", "swarm"]);

export async function CatchLocations({ locale, pokemonId, pokemonName, dataset, supportedGames, dex, view }: CatchLocationsProps) {
  const t = await getTranslations({ locale, namespace: "preview.catchMap" });
  const locations = dataset ? catchMapSpeciesLocations(dataset, pokemonId, locale) : [];
  const mapHref = (game?: CatchMapGameId, nodeId?: string, region?: CatchMapRegion) => catchMapDetailMapHref(pokemonId, dex, view, game, nodeId, region);

  return (
    <div className="catch-locations">
      {dataset && locations.length > 0 ? (
        <>
          <div className="catch-locations-toolbar">
            <p>{t("detailIntro", { name: catchMapPokemonLabel(pokemonName) })}</p>
            <Link className="catch-locations-full-map" href={mapHref(dataset.game, locations[0].nodeId, locations[0].region)}>
              {t("openFullMap")}
            </Link>
          </div>
          <div className="catch-locations-list">
            {locations.map((location) => {
              const node = catchMapGeometry(dataset.game, location.region).nodes.find((item) => item.id === location.nodeId)!;
              const showArea = location.areas.length > 1 || location.areas.some(({ area }) =>
                area.name !== `${area.location}-area` && area.name !== area.location,
              );
              return (
                <article className="catch-locations-card" key={node.id}>
                  <div className="catch-locations-heading">
                    <h3>{catchMapNodeLabel(node, locale)}</h3>
                    <Link aria-label={t("viewLocationOnMap", { location: catchMapNodeLabel(node, locale) })} href={mapHref(dataset.game, node.id, location.region)}>{t("viewOnMap")}</Link>
                  </div>
                  <div className="catch-locations-areas">
                    {location.areas.map(({ area, groups }) => (
                      <section className="catch-locations-area" key={area.id}>
                        {showArea && <h4>{catchMapAreaLabel(area, locale, dataset.game)}</h4>}
                        <ul>
                          {groups.map((group) => {
                            const conditions = group.conditions.map((condition) => catchMapConditionLabel(
                              condition,
                              locale,
                              (key) => t.has(`conditions.${key}` as never) ? t(`conditions.${key}` as never) : key,
                            )).join(", ");
                            const level = group.minLevel === group.maxLevel
                              ? t("level", { level: group.minLevel })
                              : t("levelRange", { min: group.minLevel, max: group.maxLevel });
                            return (
                              <li key={`${area.id}:${group.method}:${group.formSlug ?? ""}:${group.conditions.join(",")}:${group.minLevel}`}>
                                <span>{group.formSlug ? `${t(`forms.${group.formSlug}` as never)} · ` : ""}{t(`methods.${group.method}` as never)}</span>
                                <span>{level}{WILD_METHODS.has(group.method) ? ` · ${t("slotChance", { chance: group.chance })}` : ""}</span>
                                {conditions && <small>{conditions}</small>}
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : dataset ? (
        <div className="catch-locations-empty">
          <p>{t("detailNoLocations")}</p>
          <Link className="catch-locations-full-map" href={mapHref(dataset.game)}>{t("openFullMap")}</Link>
        </div>
      ) : (
        <div className="catch-locations-chooser">
          <p>{supportedGames.length > 0 ? t("detailChooseGame") : t("detailOutsideCoverage")}</p>
          {supportedGames.length > 0 && (
            <div className="catch-locations-game-links">
          {supportedGames.map((game) => (
                <Link key={game.id} href={catchMapDetailVersionHref(pokemonId, game.id, view)}>{game.name}</Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
