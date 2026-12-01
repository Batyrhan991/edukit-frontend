import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MockPayment } from "@/components/billing/mock-payment";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getPayment } from "@/lib/api/server";

export default async function PayPage({ params }: PageProps<"/[locale]/teacher/billing/pay/[id]">) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t.billing.pay.title}</h1>
      <div className="mt-6">
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Pay params={params} />
        </Suspense>
      </div>
    </div>
  );
}

/** Счёт виден только владельцу (сервер отвечает 404 на чужой). */
async function Pay({ params }: { params: PageProps<"/[locale]/teacher/billing/pay/[id]">["params"] }) {
  const { locale, t } = await getDictionary();
  const { id } = await params;
  const payment = await getPayment(id);
  if (!payment.ok) {
    if (payment.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/billing`);
    return <StatePanel variant="error" title={payment.reason === "disabled" ? t.billing.pay.notFound : t.auth.errors.unavailable} />;
  }

  return <MockPayment payment={payment.data} locale={locale} t={t.billing} />;
}
