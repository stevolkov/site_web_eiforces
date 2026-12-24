import PageTitle from "../components/layout/PageTitle";
import { useTextsStore } from "../content/store";

export default function PolitiqueConfidentialitePage() {
  const { texts } = useTextsStore();
  const paragraphs = (texts.legal_privacy_body || "")
    .split(/\n\s*\n/)
    .map((item) => item.trim())
    .filter(Boolean);

  return (
    <>
      <PageTitle
        eyebrow={texts.legal_privacy_eyebrow || "Vie Privée & Données"}
        title={texts.legal_privacy_title || "Politique de confidentialité"}
        subtitle={
          texts.legal_privacy_subtitle ||
          "Engagements de l'EIFORCES concernant la protection, la collecte et l'utilisation de vos données."
        }
      />

      <section className="sec-pad">
        <div className="container-12 max-w-4xl mx-auto space-y-8 text-ink-800 leading-relaxed">
          <div className="card p-8 space-y-4">
            <h2 className="font-display font-bold text-xl text-ink-900 border-b border-ink-100 pb-3">
              {texts.legal_privacy_card_title || "Protection de vos données personnelles"}
            </h2>
            {paragraphs.length > 0 ? (
              paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)
            ) : (
              <p>La politique de confidentialité sera publiée prochainement.</p>
            )}
            <p className="text-sm text-ink-600">
              Pour exercer vos droits, écrivez à <strong>{texts.contact_email}</strong> ou contactez-nous à l'adresse du siège : {texts.contact_address}.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
