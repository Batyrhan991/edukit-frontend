import { Suspense } from "react";
import { JoinForm } from "@/components/games/join-form";
import { getDictionary } from "@/i18n/dictionaries";

/** Вход в игру по PIN — без входа в EduKit (гости, решение владельца 03.12.2026). PIN может прийти из QR-кода (?pin=). */
export default async function PlayPage({ searchParams }: PageProps<"/[locale]/play">) {
  const { locale, t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t.games.play.title}</h1>
      <p className="mt-2 text-muted-foreground">{t.games.play.intro}</p>
      <div className="mt-6">
        <Suspense fallback={null}>
          <Form searchParams={searchParams} locale={locale} t={t.games.play} />
        </Suspense>
      </div>
    </div>
  );
}

async function Form({ searchParams, locale, t }: { searchParams: PageProps<"/[locale]/play">["searchParams"]; locale: Parameters<typeof JoinForm>[0]["locale"]; t: Parameters<typeof JoinForm>[0]["t"] }) {
  const pin = (await searchParams).pin;
  const initial = typeof pin === "string" && /^\d{6}$/.test(pin) ? pin : "";
  return <JoinForm locale={locale} t={t} initialPin={initial} />;
}
