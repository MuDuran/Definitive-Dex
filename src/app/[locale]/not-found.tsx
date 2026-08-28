import { useTranslations } from "next-intl";

export default function NotFound() {
  const t = useTranslations("common");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-24">
      <h1 className="text-5xl font-black text-white">404</h1>
      <p className="mt-4 text-zinc-400">{t("notFound")}</p>
    </div>
  );
}
