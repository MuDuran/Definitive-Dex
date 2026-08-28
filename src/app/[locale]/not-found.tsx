import { useTranslations } from "next-intl";

export default function NotFound() {
  const t = useTranslations("common");

  return (
    <div className="mx-auto flex w-full max-w-6xl justify-center px-4 py-24">
      <div className="rounded-2xl border border-line bg-surface p-8 text-center shadow-sm">
        <h1 className="text-5xl font-black text-ink">404</h1>
        <p className="mt-4 text-ink-muted">{t("notFound")}</p>
      </div>
    </div>
  );
}
