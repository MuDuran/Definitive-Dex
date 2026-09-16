import { setRequestLocale, getTranslations } from "next-intl/server";
import { tmsForGame } from "@/lib/tms";
import { moveForGame, zaMoveForGame } from "@/lib/moves";
import { MachineCatalog, type MachineRow } from "@/components/design-preview/MachineCatalog";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";

export async function generateMetadata({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("machinesTitle"), robots: { index: false, follow: false } };
}
export default async function MachinesPage({ params, searchParams }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const { game, dex } = previewContext(await searchParams);
  const realtime = game.moveSchema === "real-time";
  const rows: MachineRow[] = tmsForGame(game.id).map((machine) => {
    if (realtime) {
      const move = zaMoveForGame(machine.move, game);
      return { ...machine, type: move?.type ?? "unknown", power: move?.power ?? null, cooldown: move?.cooldown, windup: move?.frames.windUp, multiHit: move?.multiHit };
    }
    const move = moveForGame(machine.move, game);
    return { ...machine, type: move?.type ?? "unknown", power: move?.power ?? null, accuracy: move?.accuracy, pp: move?.pp };
  });
  return <PreviewShell game={game} dex={dex}><MachineCatalog key={game.id} rows={rows} realtime={realtime} gameId={game.id} dex={dex} /></PreviewShell>;
}
