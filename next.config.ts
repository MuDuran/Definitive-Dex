import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  images: {
    // Pokémon sprites are hosted by PokeAPI.
    remotePatterns: [
      { protocol: "https", hostname: "raw.pokeapi.co" },
      { protocol: "https", hostname: "raw.githubusercontent.com" }
    ]
  },
  // U2: the opt-in `/[locale]/design-preview/**` routes are gone (adopted as
  // production routes, see the route map in the U2 plan) -- these three
  // permanent redirects keep any bookmarked/shared design-preview link
  // working. Query strings are preserved by Next.js automatically.
  async redirects() {
    return [
      {
        source: "/:locale(en|pt)/design-preview",
        destination: "/:locale/pokedex",
        permanent: true
      },
      {
        source: "/:locale(en|pt)/design-preview/games",
        destination: "/:locale",
        permanent: true
      },
      {
        source: "/:locale(en|pt)/design-preview/:path*",
        destination: "/:locale/:path*",
        permanent: true
      }
    ];
  }
};

export default withNextIntl(nextConfig);
