// Offline title-level gate for the Phase 0/5 dex-view contract.
// Run via npm run verify:dex-views.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonicalDexUrl, GAME_DEX_VIEWS, entriesForDexView, resolveDexView, supportsDexView } from "@/lib/dex-views.ts";
import { DEX_DATA } from "@/lib/dex.ts";
import { GAMES, getGame } from "@/lib/games.ts";
import { availableSpeciesIdsForGame } from "@/lib/availability.ts";
import { primaryFormForGame, primaryFormForDexInGame } from "@/lib/forms.ts";
import swshFixture from "../src/data/species/sword-shield-availability.json" with { type: "json" };
import svFixture from "../src/data/species/scarlet-violet-availability.json" with { type: "json" };

let checks = 0;
function check(label, fn) { fn(); checks++; console.log(`PASS ${label}`); }
const ids = (rows) => rows.map(({ id }) => id);

check("contract is title-complete with regional counts matching committed rosters", () => {
  assert.equal(Object.keys(GAME_DEX_VIEWS).length, GAMES.length);
  for (const game of GAMES) {
    const item = GAME_DEX_VIEWS[game.id];
    assert.ok(item, game.id);
    assert.equal(item.gameId, game.id);
    assert.deepEqual(item.regional.map(({ dexId, count }) => [dexId, count]), game.pokedexes.map((dexId) => [dexId, DEX_DATA[dexId].length]));
    for (const view of [item.national, item.compatible]) {
      if (view.status === "unverified") continue;
      assert.ok(view.evidence.length, `${game.id} enabled/decided view has evidence`);
      for (const evidence of view.evidence) {
        assert.match(evidence.url, /^https:\/\//, game.id);
        assert.ok(evidence.section.trim(), `${game.id} evidence section`);
        assert.equal(evidence.checked, "2026-09-23", game.id);
        assert.ok(evidence.boundary.trim(), `${game.id} release boundary`);
      }
    }
  }
});

const nationalCaps = {
  ruby: 386, sapphire: 386, emerald: 386, firered: 386, leafgreen: 386,
  diamond: 493, pearl: 493, platinum: 493, heartgold: 493, soulsilver: 493,
  black: 649, white: 649, "black-2": 649, "white-2": 649,
  x: 721, y: 721, "omega-ruby": 721, "alpha-sapphire": 721,
  "brilliant-diamond": 493, "shining-pearl": 493
};
const nationalSections = {
  ruby: "Ruby and Sapphire", sapphire: "Ruby and Sapphire", emerald: "Emerald",
  firered: "FireRed and LeafGreen", leafgreen: "FireRed and LeafGreen",
  diamond: "Diamond, Pearl, and Platinum", pearl: "Diamond, Pearl, and Platinum", platinum: "Diamond, Pearl, and Platinum",
  heartgold: "HeartGold and SoulSilver", soulsilver: "HeartGold and SoulSilver",
  black: "Black and White", white: "Black and White", "black-2": "Black 2 and White 2", "white-2": "Black 2 and White 2",
  x: "X and Y", y: "X and Y", "omega-ruby": "Omega Ruby and Alpha Sapphire", "alpha-sapphire": "Omega Ruby and Alpha Sapphire",
  "brilliant-diamond": "Brilliant Diamond and Shining Pearl", "shining-pearl": "Brilliant Diamond and Shining Pearl"
};
for (const [gameId, cap] of Object.entries(nationalCaps)) {
  check(`${gameId} National view is exactly species 1–${cap}`, () => {
    const game = getGame(gameId);
    assert.ok(game && supportsDexView(game, "national"));
    const rows = entriesForDexView(game, "national", game.pokedexes[0]);
    assert.equal(rows.length, cap);
    assert.deepEqual(ids(rows), Array.from({ length: cap }, (_, i) => i + 1));
    assert.ok(!rows.some(({ id }) => id > cap));
    assert.equal(GAME_DEX_VIEWS[gameId].national.max, cap);
    const [evidence] = GAME_DEX_VIEWS[gameId].national.evidence;
    assert.ok(evidence.section.includes(nationalSections[gameId]), `${gameId} title source section`);
    assert.ok(evidence.boundary.includes(`#001–${cap}`), `${gameId} source boundary`);
  });
}

check("Gen II is labeled Old Pokédex order and uses the 251-entry Johto roster", () => {
  const nationalIds = Array.from({ length: 251 }, (_, i) => i + 1);
  for (const gameId of ["gold", "silver", "crystal"]) {
    const game = getGame(gameId);
    assert.equal(GAME_DEX_VIEWS[gameId].national.kind, "old-order");
    assert.deepEqual(ids(entriesForDexView(game, "national", game.pokedexes[0])), nationalIds);
  }
});

check("version switching carries a selected nonregional view into the sibling resolver", () => {
  const badge = readFileSync(new URL("../src/components/design-preview/GameBadge.tsx", import.meta.url), "utf8");
  assert.match(badge, /view && view !== "regional" \? `&view=\$\{view\}`/);
  assert.match(badge, /view === "national" \? "" : `&dex=\$\{siblingDex\}`/);
  for (const gameId of ["gold", "silver", "crystal"]) {
    const game = getGame(gameId);
    const fallback = resolveDexView(game, "compatible", undefined);
    assert.equal(fallback.view, "regional");
    assert.equal(fallback.warning, "unsupported-compatible");
  }
});

check("National card defaults use each game's primary form even outside regional dexes", () => {
  const game = getGame("firered");
  const deoxys = entriesForDexView(game, "national", game.pokedexes[0]).find(({ id }) => id === 386);
  assert.ok(deoxys);
  assert.equal(primaryFormForGame(deoxys.id, game), "deoxys-attack");
  assert.equal(primaryFormForDexInGame(deoxys.id, game.pokedexes[0], game), null);
});

check("Gen II count uses Old Pokédex label in both locales", () => {
  const fieldGuide = readFileSync(new URL("../src/components/design-preview/FieldGuide.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/app/[locale]/pokedex/page.tsx", import.meta.url), "utf8");
  const en = JSON.parse(readFileSync(new URL("../messages/en.json", import.meta.url), "utf8"));
  const pt = JSON.parse(readFileSync(new URL("../messages/pt.json", import.meta.url), "utf8"));
  assert.match(page, /oldOrderView=\{oldOrderView\}/);
  assert.match(fieldGuide, /d\(oldOrderView \? "viewOldOrder" : "viewNational"\)/);
  assert.notEqual(en.dex.viewOldOrder, en.dex.viewNational);
  assert.notEqual(pt.dex.viewOldOrder, pt.dex.viewNational);
});

check("verified National title ranges match their title-level contract", () => {
  for (const game of GAMES) {
    const contract = GAME_DEX_VIEWS[game.id].national;
    if (contract.status !== "present" || contract.kind !== "national") continue;
    const rows = entriesForDexView(game, "national", game.pokedexes[0]);
    assert.equal(rows.length, contract.max, game.id);
    assert.deepEqual(ids(rows), Array.from({ length: contract.max }, (_, i) => i + 1), game.id);
  }
});

check("National membership has fixed probes at each title cap", () => {
  for (const [gameId, cap] of Object.entries(nationalCaps)) {
    const game = getGame(gameId);
    const rows = entriesForDexView(game, "national", game.pokedexes[0]);
    const rendered = new Set(ids(rows));
    for (const id of [1, Math.min(25, cap), Math.min(151, cap), cap]) assert.ok(rendered.has(id), `${gameId} contains #${id}`);
    if (cap < 649) assert.ok(!rendered.has(cap + 1), `${gameId} excludes #${cap + 1}`);
    assert.ok(!rendered.has(905), `${gameId} excludes #905`);
  }
});

check("Platinum and BDSP regional membership distinguishes Manaphy, Rotom, Eevee, and Giratina", () => {
  const sinnoh = new Map(DEX_DATA["original-sinnoh"].map((row) => [row.id, row.entryNumber]));
  const platinum = new Map(DEX_DATA["extended-sinnoh"].map((row) => [row.id, row.entryNumber]));
  assert.equal(sinnoh.get(490), 151); assert.equal(platinum.get(490), 151);
  assert.equal(sinnoh.has(479), false); assert.equal(platinum.get(479), 152);
  assert.equal(sinnoh.has(133), false); assert.equal(platinum.get(133), 163);
  assert.equal(sinnoh.has(487), false); assert.equal(platinum.get(487), 210);
});

check("Unova regional number #000 remains intact", () => {
  assert.equal(DEX_DATA["original-unova"][0].entryNumber, 0);
  assert.equal(DEX_DATA["updated-unova"][0].entryNumber, 0);
  const black = getGame("black");
  assert.equal(entriesForDexView(black, "regional", "original-unova")[0].entryNumber, 0);
});

check("corrected Compatible boundaries are 153, 802, and 807", () => {
  for (const gameId of ["lets-go-pikachu", "lets-go-eevee"]) {
    const game = getGame(gameId); const set = availableSpeciesIdsForGame(game);
    assert.equal(set.size, 153); assert.ok(set.has(808) && set.has(809)); assert.ok(!set.has(152));
  }
  for (const gameId of ["sun", "moon"]) assert.equal(availableSpeciesIdsForGame(getGame(gameId)).size, 802);
  for (const gameId of ["ultra-sun", "ultra-moon"]) assert.equal(availableSpeciesIdsForGame(getGame(gameId)).size, 807);
  const lgp = ids(entriesForDexView(getGame("lets-go-pikachu"), "compatible", "letsgo-kanto"));
  assert.deepEqual(lgp, [...Array.from({ length: 151 }, (_, i) => i + 1), 808, 809]);
  for (const [gameId, max] of [["sun", 802], ["ultra-sun", 807]]) {
    const game = getGame(gameId); const rendered = new Set(ids(entriesForDexView(game, "compatible", game.pokedexes[0])));
    for (const id of [1, 151, 251, 386, 721, 802, 803, 807, 808, 809]) assert.equal(rendered.has(id), id <= max, `${gameId} #${id}`);
  }
});

check("curated Compatible view output matches independent committed roster fixtures", () => {
  for (const [gameId, fixture] of [["sword", swshFixture], ["shield", swshFixture], ["scarlet", svFixture], ["violet", svFixture]]) {
    const game = getGame(gameId);
    const output = ids(entriesForDexView(game, "compatible", game.pokedexes[0]));
    assert.deepEqual(output, fixture.availableSpeciesIds, gameId);
    for (const id of [1, 25, 151, 386, 493, 649, 721, 809, 905]) {
      const expected = fixture.availableSpeciesIds.includes(id);
      assert.equal(output.includes(id), expected, `${gameId} fixed probe #${id}`);
    }
  }
});

check("canonical query URLs preserve locale and relevant parameters", () => {
  const conflict = { game: "platinum", view: "national", dex: "extended-sinnoh", form: "base", q: "Mr. Mime" };
  assert.equal(canonicalDexUrl("en", conflict, true), "/pokedex?game=platinum&view=national&form=base&q=Mr.+Mime");
  assert.equal(canonicalDexUrl("pt", conflict, true), "/pt/pokedex?game=platinum&view=national&form=base&q=Mr.+Mime");
  const foreign = { game: "platinum", dex: "paldea", view: "regional", sort: "name" };
  assert.equal(canonicalDexUrl("en", foreign, true), "/pokedex?game=platinum&view=regional&sort=name");
  assert.equal(canonicalDexUrl("pt", foreign, true), "/pt/pokedex?game=platinum&view=regional&sort=name");
});

check("broad view context survives FieldGuide detail, detail back, shell nav, and language links", () => {
  const guide = readFileSync(new URL("../src/components/design-preview/FieldGuide.tsx", import.meta.url), "utf8");
  const detail = readFileSync(new URL("../src/app/[locale]/pokemon/[id]/page.tsx", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../src/components/design-preview/PreviewShell.tsx", import.meta.url), "utf8");
  assert.match(guide, /view !== "regional" \? `&view=\$\{view\}`/);
  assert.match(detail, /const viewQuery = selectedView === "national" \|\| selectedView === "compatible"/);
  assert.match(detail, /const back = generationContext \? "\/pokedex" : `\/pokedex\?game=\$\{game\.id\}\$\{selectedView === "national" \? "" : `&dex=\$\{dex\}`\}\$\{viewQuery\}`/);
  assert.match(detail, /selectedView === "national" \? "" : `&dex=\$\{membership\.pokedex\}`/);
  assert.match(detail, /selectedView === "national" \? `\?game=\$\{game\.id\}` : gameQuery\(game, dex\)/);
  assert.match(guide, /view === "regional" \? `&dex=\$\{dex\}` : ""/);
  const pokedex = readFileSync(new URL("../src/app/[locale]/pokedex/page.tsx", import.meta.url), "utf8");
  assert.match(pokedex, /view === "regional" \? primaryFormForDexInGame\(entry\.id, dex, game\) : primaryFormForGame\(entry\.id, game\)/);
  assert.match(pokedex, /game\.pokedexes\.length > 1 && view === "regional"/);
  assert.match(shell, /&view=\$\{view\}/);
  assert.match(shell, /href=\{`\$\{pathname\}\$\{routeQuery\}`\}[\s\S]*locale=\{lang\}/);
});

check("acquisition controls and chips are restricted to regional view", () => {
  const guide = readFileSync(new URL("../src/components/design-preview/FieldGuide.tsx", import.meta.url), "utf8");
  assert.match(guide, /view === "regional" && entries\.some\(\(entry\) => entry\.exclusivity !== undefined\)/);
  assert.match(guide, /view === "regional" && entry\.exclusivity === "trade-only"/);
  assert.match(guide, /view === "regional" && entry\.exclusivity === "exclusive"/);
});

check("evidence-gated support rejects unsupported modern National titles", () => {
  for (const gameId of ["sword", "shield", "legends-arceus"]) assert.equal(supportsDexView(getGame(gameId), "national"), false);
  assert.equal(GAME_DEX_VIEWS.sword.national.status, "absent");
  assert.equal(GAME_DEX_VIEWS["legends-arceus"].national.status, "absent");
  assert.equal(GAME_DEX_VIEWS.red.national.status, "absent");
});

check("view/dex query decisions are explicit and preserve legacy dex links", () => {
  const platinum = getGame("platinum");
  assert.deepEqual(resolveDexView(platinum, "national", "extended-sinnoh"), { view: "national", conflict: true, invalidDex: false });
  assert.deepEqual(resolveDexView(platinum, undefined, "original-sinnoh"), { view: "regional", conflict: false, invalidDex: true });
  assert.deepEqual(resolveDexView(getGame("scarlet"), "national", undefined), { view: "regional", warning: "unsupported-national", conflict: false, invalidDex: false });
  assert.deepEqual(resolveDexView(getGame("platinum"), "compatible", undefined), { view: "regional", warning: "unsupported-compatible", conflict: false, invalidDex: false });
  assert.deepEqual(resolveDexView(platinum, "wat", undefined), { view: "regional", warning: "invalid-view", conflict: false, invalidDex: false });
  assert.deepEqual(resolveDexView(platinum, ["national", "compatible"], undefined), { view: "regional", warning: "invalid-view", conflict: false, invalidDex: false });
  assert.deepEqual(resolveDexView(platinum, undefined, ["extended-sinnoh", "original-sinnoh"]), { view: "regional", conflict: false, invalidDex: true });
});

check("canonical dex redirects retain a localized one-time correction marker", () => {
  const conflict = canonicalDexUrl("en", { game: "platinum", view: "national", dex: "extended-sinnoh", correction: "view-dex" }, true);
  assert.equal(conflict, "/pokedex?game=platinum&view=national&correction=view-dex");
  const foreign = canonicalDexUrl("pt", { game: "platinum", dex: "original-sinnoh", correction: "dex", correctionDex: "original-sinnoh" }, true);
  assert.equal(foreign, "/pt/pokedex?game=platinum&correction=dex&correctionDex=original-sinnoh");
  const page = readFileSync(new URL("../src/app/[locale]/pokedex/page.tsx", import.meta.url), "utf8");
  assert.match(page, /correction === "view-dex"[\s\S]*?viewOverridesDex/);
  assert.match(page, /correction === "dex"[\s\S]*?correctionDex/);
  assert.match(page, /redirect\(canonicalDexUrl\(locale, \{/);
  for (const locale of ["en", "pt"]) {
    const messages = JSON.parse(readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), "utf8"));
    assert.ok(messages.dex.viewOverridesDex);
    assert.ok(messages.dex.invalidDexShown.includes("{dex}"));
  }
});

check("generation-only move routes retain a standalone shell and representative labels", () => {
  const movePage = readFileSync(new URL("../src/app/[locale]/moves/page.tsx", import.meta.url), "utf8");
  assert.match(movePage, /<PreviewShell game=\{requestedGame \? game : undefined\}/);
  assert.match(movePage, /requestedGame && <GameBadge/);
  assert.match(movePage, /generationSubtitle[\s\S]*versionGroup/);
  const shell = readFileSync(new URL("../src/components/design-preview/PreviewShell.tsx", import.meta.url), "utf8");
  assert.match(shell, /pathname === "\/moves" && searchParams\.has\("gen"\)[\s\S]*tabGames[\s\S]*tabMoves/);
  assert.doesNotMatch(shell.match(/pathname === "\/moves" && searchParams\.has\("gen"\)\s*\? \[([\s\S]*?)\]\s*: \[/)?.[1] ?? "", /tabHub|tabDex/);
  const recordPage = readFileSync(new URL("../src/app/[locale]/pokemon/[id]/page.tsx", import.meta.url), "utf8");
  assert.match(recordPage, /generationContext && <p[\s\S]*generationMoveTableLabel/);
  assert.match(recordPage, /!generationContext \|\| existsInGame\(parsed, game\)/);
  const badge = readFileSync(new URL("../src/components/design-preview/GameBadge.tsx", import.meta.url), "utf8");
  assert.match(badge, /pathname === "\/moves" \|\| pathname\.startsWith\("\/moves\/"\)/);
  assert.match(badge, /methodSuffix/);
});

check("multi-dex regional union is deduplicated for compatibility where declared", () => {
  const x = getGame("x");
  const rows = x.pokedexes.flatMap((dex) => DEX_DATA[dex]);
  const distinct = new Set(rows.map(({ id }) => id));
  assert.equal(distinct.size, rows.length);
  assert.equal(GAME_DEX_VIEWS.x.regional.length, 3);
});

console.log(`\n${checks} dex-view checks passed.`);
