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
  }
};

export default withNextIntl(nextConfig);
