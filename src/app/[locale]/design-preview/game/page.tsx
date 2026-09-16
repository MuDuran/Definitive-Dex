import { setRequestLocale, getTranslations } from "next-intl/server";
import { GameHub } from "@/components/design-preview/GameHub";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";

export async function generateMetadata({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("hubTitle"), robots: { index: false, follow: false } };
}

export default async function GameHubPage({ params, searchParams }: PreviewPageProps) {
  const { locale } = await params; setRequestLocale(locale);
  const { game, dex } = previewContext(await searchParams);
  return <PreviewShell game={game} dex={dex}><GameHub game={game} dex={dex} /></PreviewShell>;
}
