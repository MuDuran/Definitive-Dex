import { setRequestLocale, getTranslations } from "next-intl/server";
import { tmsForGame } from "@/lib/tms";
import { moveForGame, zaMoveForGame } from "@/lib/moves";
import { MachineCatalog, type MachineRow } from "@/components/design-preview/MachineCatalog";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";
// server-only: see moves/page.tsx's own comment on this import.
import { moveDescription } from "@/lib/descriptions";
import { tooltipText } from "@/lib/tooltip-text";

export async function generateMetadata({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("machinesTitle") };
}
export default async function MachinesPage({ params, searchParams }: PreviewPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { game, dex } = previewContext(await searchParams);
  const tGames = await getTranslations("games");
  const realtime = game.moveSchema === "real-time";
  const rows: MachineRow[] = tmsForGame(game.id).map((machine) => {
    const description = tooltipText(moveDescription(machine.move, game), game, locale, (id) => tGames(id));
    if (realtime) {
      const move = zaMoveForGame(machine.move, game);
      const damageClass = move ? (move.category.toLowerCase() as MachineRow["damageClass"]) : null;
      return { ...machine, type: move?.type ?? "unknown", damageClass, power: move?.power ?? null, cooldown: move?.cooldown, windup: move?.frames.windUp, multiHit: move?.multiHit, description };
    }
    const move = moveForGame(machine.move, game);
    return { ...machine, type: move?.type ?? "unknown", damageClass: move?.damageClass ?? null, power: move?.power ?? null, accuracy: move?.accuracy, pp: move?.pp, description };
  });
  return <PreviewShell game={game} dex={dex}><MachineCatalog key={game.id} rows={rows} realtime={realtime} game={game} gameId={game.id} dex={dex} /></PreviewShell>;
}
