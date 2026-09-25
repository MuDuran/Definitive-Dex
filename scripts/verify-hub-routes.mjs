// Runtime smoke checks for the generation hub routes and canonical dex redirects.
// Run against a production server with:
//   node scripts/verify-hub-routes.mjs [base-url]
// The base URL defaults to http://127.0.0.1:3000. Set HUB_BASE_URL to override it.

const baseUrl = new URL(process.argv[2] ?? process.env.HUB_BASE_URL ?? "http://127.0.0.1:3000");
let checks = 0;
const failures = [];

function check(label, condition, detail = "") {
  checks++;
  if (!condition) {
    failures.push(`${label}${detail ? `: ${detail}` : ""}`);
    console.error(`FAIL ${failures.at(-1)}`);
    return;
  }
  console.log(`PASS ${label}`);
}

function visibleText(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function get(path, options = {}) {
  const response = await fetch(new URL(path, baseUrl), { redirect: "manual", ...options });
  const body = await response.text();
  check(`${options.label ?? path} responds successfully`, response.status >= 200 && response.status < 400, `HTTP ${response.status}`);
  return { response, body, url: response.url };
}

for (const locale of ["en", "pt"]) {
  const homeLabel = locale === "en" ? "Home" : "Início";
  const homeHref = `href="/${locale}"`;
  const homePages = [
    ["general", `/${locale}/type-chart`],
    ["generation moves", `/${locale}/moves?gen=4`],
    ["game context", `/${locale}/pokemon/4?game=red&dex=kanto`],
  ];
  for (const [variant, path] of homePages) {
    const page = await get(path, { label: `${locale}: ${variant} Home navigation` });
    const nav = page.body.match(/<nav\b[^>]*aria-label="(?:Field guide|Guia de campo)"[^>]*>([\s\S]*?)<\/nav>/i)?.[1] ?? "";
    const links = [...nav.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)].map(([anchor]) => anchor);
    const first = links[0] ?? "";
    check(`${locale}: ${variant} navigation puts Home first`,
      first.includes(homeHref) && visibleText(first).includes(homeLabel));
    check(`${locale}: ${variant} navigation keeps Home inactive off the root page`,
      !/aria-current="page"/.test(first));
    const activeLabels = variant === "general"
      ? ["Type chart", "Tabela de tipos"]
      : variant === "generation moves"
        ? ["Moves", "Movimentos"]
        : ["Pokédex"];
    const current = links.find((anchor) => /aria-current="page"/.test(anchor)) ?? "";
    check(`${locale}: ${variant} navigation preserves its active destination`,
      !!current && activeLabels.some((label) => visibleText(current).includes(label)));
    if (variant === "game context") {
      check(`${locale}: game navigation retains a separate Game guide tab`,
        nav.includes(`/${locale}/game`) && visibleText(nav).includes(locale === "en" ? "Game guide" : "Guia do jogo"));
    }
  }

  const moveLabel = locale === "en" ? "Representative moves" : "Movimentos representativos";
  const movesNav = locale === "en" ? "Moves" : "Movimentos";
  const methodLabel = locale === "en" ? "Egg moves" : "Movimentos de ovo";
  const staleNotice = locale === "en"
    ? /The requested regional dex [“\"]original-sinnoh[”\"] does not belong to this game/i
    : /Pok[eé]dex regional [“\"]original-sinnoh[”\"] solicitada não pertence/i;

  const pokemon = await get(`/${locale}/pokemon/4?gen=4`);
  const pokemonText = visibleText(pokemon.body);
  check(`${locale}: generation Pokémon page renders representative move label`, pokemonText.includes(moveLabel));
  check(`${locale}: generation Pokémon page renders its learnset section`, /<section\b[^>]*id="moves"/.test(pokemon.body));

  const generationMoves = await get(`/${locale}/moves?gen=4`);
  const movesText = visibleText(generationMoves.body);
  const selectedMoveLink = [...generationMoves.body.matchAll(/<a\b[^>]*aria-current="page"[^>]*>[\s\S]*?<\/a>/gi)]
    .some(([anchor]) => anchor.includes(`href="/${locale}/moves?gen=4"`) && visibleText(anchor).includes(movesNav));
  check(`${locale}: generation move page renders standalone navigation`, selectedMoveLink);
  check(`${locale}: generation move page renders representative version-group label`,
    movesText.includes(locale === "en" ? "Generation 4 represented by" : "Geração 4 representada por"));
  check(`${locale}: generation move page has no current-game badge`,
    !new RegExp(locale === "en" ? "Current game" : "Jogo atual", "i").test(visibleText(generationMoves.body)));

  const eggMoves = await get(`/${locale}/moves?game=scarlet&method=egg`);
  const eggOptionSelected = [...eggMoves.body.matchAll(/<option\b[^>]*>[\s\S]*?<\/option>/gi)]
    .some(([option]) => /\bvalue="egg"/.test(option) && /\bselected(?:="")?/.test(option) && visibleText(option).includes(methodLabel));
  check(`${locale}: egg method is selected in the method control`, eggOptionSelected);
  const siblingLink = new RegExp(`href="/${locale}/moves\\?game=violet&amp;dex=paldea&amp;method=egg"`, "i");
  check(`${locale}: sibling game link preserves method=egg`, siblingLink.test(eggMoves.body));

  const stalePath = `/${locale}/pokedex?game=platinum&dex=original-sinnoh`;
  const stale = await get(stalePath, { label: `${locale}: stale Platinum dex URL` });
  const redirectLocation = stale.response.headers.get("location");
  const canonicalRedirectPath = locale === "en" ? "/pokedex" : `/${locale}/pokedex`;
  const settledPokedexPath = `/${locale}/pokedex`;
  check(`${locale}: stale dex URL redirects to canonical correction URL`,
    [301, 302, 303, 307, 308].includes(stale.response.status)
      && !!redirectLocation
      && new URL(redirectLocation, baseUrl).pathname === canonicalRedirectPath
      && new URL(redirectLocation, baseUrl).searchParams.get("game") === "platinum"
      && new URL(redirectLocation, baseUrl).searchParams.get("correction") === "dex"
      && new URL(redirectLocation, baseUrl).searchParams.get("correctionDex") === "original-sinnoh",
    `${stale.response.status} ${redirectLocation}`);

  const seen = new Set([new URL(stalePath, baseUrl).href]);
  let nextUrl = new URL(redirectLocation, baseUrl);
  let correction;
  let loopDetected = false;
  for (let redirects = 0; redirects <= 5; redirects++) {
    if (seen.has(nextUrl.href)) {
      loopDetected = true;
      break;
    }
    seen.add(nextUrl.href);
    const response = await fetch(nextUrl, { redirect: "manual" });
    const body = await response.text();
    if (response.status >= 200 && response.status < 300) {
      correction = { response, body };
      break;
    }
    const location = response.headers.get("location");
    if (![301, 302, 303, 307, 308].includes(response.status) || !location) break;
    nextUrl = new URL(location, nextUrl);
  }
  check(`${locale}: canonical correction redirects settle on the localized route without a loop`,
    !loopDetected && correction?.response.status === 200 && nextUrl.pathname === settledPokedexPath,
    `final ${nextUrl.pathname}`);
  check(`${locale}: canonical correction page shows localized notice`, !!correction && staleNotice.test(visibleText(correction.body)));

  const national = await get(`/${locale}/pokedex?game=x&view=national`);
  check(`${locale}: canonical National Pokédex route does not redirect`, national.response.status === 200);
  check(`${locale}: National view omits the regional dex tabs`, !new RegExp(`aria-label="${locale === "en" ? "Regional Pokédex" : "Pokédex Regional"}"`).test(national.body));
  const nationalDetail = await get(`/${locale}/pokemon/25?game=black&view=national`);
  check(`${locale}: National detail route renders`, nationalDetail.response.status === 200);
  check(`${locale}: paired game link preserves National without dex`, new RegExp(`href="/${locale}/pokemon/25\\?game=white&amp;view=national`).test(nationalDetail.body));
  check(`${locale}: National detail backlink omits dex`, new RegExp(`href="/${locale}/pokedex\\?game=black&amp;view=national`).test(nationalDetail.body));
}

console.log(`\n${checks - failures.length}/${checks} runtime route checks passed against ${baseUrl.origin}.`);
if (failures.length) process.exitCode = 1;
