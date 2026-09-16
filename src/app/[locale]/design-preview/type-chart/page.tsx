import { setRequestLocale, getTranslations } from "next-intl/server";
import { WeaknessGuide } from "@/components/design-preview/WeaknessGuide";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";

export async function generateMetadata({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("weaknessTitle"), robots: { index: false, follow: false } };
}
export default async function WeaknessPage({ params, searchParams }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const { game, dex } = previewContext(await searchParams);
  return <PreviewShell game={game} dex={dex}><WeaknessGuide key={game.id} gen={game.gen} /></PreviewShell>;
}
