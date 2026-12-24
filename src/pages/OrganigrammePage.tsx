import PageTitle from "../components/layout/PageTitle";
import OrgChart from "../components/common/OrgChart";
import { useTextsStore } from "../content/store";

export default function OrganigrammePage() {
  const { texts } = useTextsStore();
  return (
    <>
      <PageTitle
        eyebrow={texts.org_chart_page_eyebrow || "Organisation"}
        title={texts.org_chart_page_title || "Organigramme"}
        subtitle={
          texts.org_chart_page_subtitle ||
          "Une chaîne de commandement claire : tutelle étatique, conseil d'administration, direction générale et divisions opérationnelles."
        }
      />

      <section className="sec-pad">
        <div className="container-12">
          <OrgChart />
        </div>
      </section>
    </>
  );
}
