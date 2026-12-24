import PageTitle from "../components/layout/PageTitle";
import { useTextsStore } from "../content/store";

export default function MentionsLegalesPage() {
  const { texts } = useTextsStore();
  const paragraphs = (texts.legal_mentions_body || "")
    .split(/\n\s*\n/)
    .map((item) => item.trim())
    .filter(Boolean);

  return (
    <>
      <PageTitle
        eyebrow={texts.legal_mentions_eyebrow || "Informations Légales"}
        title={texts.legal_mentions_title || "Mentions légales"}
        subtitle={
          texts.legal_mentions_subtitle ||
          "Cadre juridique, responsabilités et conditions d'utilisation de la plateforme EIFORCES."
        }
      />

      <section className="sec-pad">
        <div className="container-12 max-w-4xl mx-auto space-y-8 text-ink-800 leading-relaxed">
          <div className="card p-8 space-y-4">
            <h2 className="font-display font-bold text-xl text-ink-900 border-b border-ink-100 pb-3">
              {texts.legal_mentions_card_title || "Éditeur du site et conditions d'utilisation"}
            </h2>
            {paragraphs.length > 0 ? (
              paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)
            ) : (
              <p>Les mentions légales seront publiées prochainement.</p>
            )}
            <ul className="list-disc pl-5 space-y-1 text-sm text-ink-700">
              <li><strong>Création :</strong> {texts.site_decree}</li>
              <li><strong>Siège Social :</strong> {texts.contact_address}</li>
              <li><strong>Campus d'Instruction :</strong> {texts.contact_campus}</li>
              <li><strong>Téléphone :</strong> {texts.contact_phone}</li>
              <li><strong>E-mail :</strong> {texts.contact_email}</li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
