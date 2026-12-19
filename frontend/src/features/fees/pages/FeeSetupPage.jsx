import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGetYearsQuery } from "@/features/academics/api/academicsApiSlice";
import { NoActiveYear } from "@/features/academics/components/NoActiveYear";
import { BillingPeriods } from "@/features/fees/components/BillingPeriods";
import { Discounts } from "@/features/fees/components/Discounts";
import { FeeItems } from "@/features/fees/components/FeeItems";
import { FilterSelect } from "@/features/fees/components/feeUi";
import { usePermissions } from "@/hooks/usePermissions";

export default function FeeSetupPage() {
  const { t } = useTranslation();
  const { canAccess } = usePermissions();
  const canManage = canAccess(["fees.structure.manage"]);
  const query = useGetYearsQuery();
  const [chosen, setChosen] = useState("");

  return (
    <PageContainer variant="full">
      <PageHeader title={t("fees.setupTitle")} description={t("fees.setupSubtitle")} />
      <AsyncContent query={query}>
        {(years) => {
          const yearId = Number(chosen) || years.find((year) => year.is_active)?.id;
          if (!yearId) return <NoActiveYear />;
          return (
            <>
              {years.length > 1 ? (
                <FilterSelect
                  id="fee-year"
                  className="sm:w-56"
                  label={t("nav.years")}
                  value={yearId}
                  onChange={setChosen}
                  options={years.map(({ id, name }) => ({ value: id, label: name }))}
                />
              ) : null}
              <Tabs defaultValue="items">
                <TabsList className="max-w-full overflow-x-auto">
                  <TabsTrigger value="items">{t("fees.items")}</TabsTrigger>
                  <TabsTrigger value="periods">{t("fees.periods")}</TabsTrigger>
                  {canAccess(["fees.discounts.manage"]) ? (
                    <TabsTrigger value="discounts">{t("fees.discounts")}</TabsTrigger>
                  ) : null}
                </TabsList>
                <TabsContent value="items" className="flex flex-col gap-3 pt-2">
                  <p className="text-muted-foreground">{t("fees.itemsHint")}</p>
                  <FeeItems yearId={yearId} canManage={canManage} />
                </TabsContent>
                <TabsContent value="periods" className="flex flex-col gap-3 pt-2">
                  <p className="text-muted-foreground">{t("fees.periodsHint")}</p>
                  <BillingPeriods yearId={yearId} canManage={canManage} />
                </TabsContent>
                <TabsContent value="discounts" className="flex flex-col gap-3 pt-2">
                  <p className="text-muted-foreground">{t("fees.discountsHint")}</p>
                  <Discounts />
                </TabsContent>
              </Tabs>
            </>
          );
        }}
      </AsyncContent>
    </PageContainer>
  );
}
