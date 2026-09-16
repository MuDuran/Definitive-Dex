import { useTranslations } from "next-intl";
import { getDefaultGame } from "@/lib/games";
import { PreviewShell } from "@/components/design-preview/PreviewShell";

// D6: renders inside the production shell (not the bare pre-U2 styling) so
// a 404 still carries the header/tabs/game-select chrome every other route
// has. No arriving ?game=/?dex= to resolve here (this is next.js's own
// not-found boundary, no searchParams) -- falls back to the same default
// context getDefaultGame(1) provides elsewhere.
export default function NotFound() {
  const t = useTranslations("common");
  const game = getDefaultGame(1);
  const dex = game.pokedexes[0];

  return (
    <PreviewShell game={game} dex={dex}>
      <div className="mx-auto flex w-full max-w-6xl justify-center px-4 py-24">
        <div className="rounded-2xl border border-line bg-surface p-8 text-center shadow-sm">
          <h1 className="text-5xl font-black text-ink">404</h1>
          <p className="mt-4 text-ink-muted">{t("notFound")}</p>
        </div>
      </div>
    </PreviewShell>
  );
}
