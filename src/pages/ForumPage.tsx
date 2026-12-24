import PageTitle from "../components/layout/PageTitle";
import { MessageSquare, LogIn } from "lucide-react";
import { useTextsStore } from "../content/store";

export default function ForumPage() {
  const { texts } = useTextsStore();
  return (
    <>
      <PageTitle
        eyebrow={texts.forum_page_eyebrow || "Communauté"}
        title={texts.forum_page_title || "Forum EIFORCES"}
        subtitle={texts.forum_page_subtitle || "Espace d'échange entre anciens auditeurs, chercheurs et personnels."}
      />
      <section className="sec-pad">
        <div className="container-12 text-center max-w-xl mx-auto">
          <div className="w-16 h-16 rounded bg-primary-50 text-primary-700 grid place-items-center mx-auto">
            <MessageSquare className="w-8 h-8" />
          </div>
          <h2 className="font-display font-bold text-2xl text-ink-900 mt-4">
            {texts.forum_page_heading || "Le forum sera bientôt rouvert"}
          </h2>
          <p className="text-ink-600 mt-2">
            {texts.forum_page_body ||
              "Le forum EIFORCES est en cours de préparation. Il permettra aux anciens stagiaires, formateurs et chercheurs d'échanger sur les pratiques professionnelles et les enjeux de sécurité en Afrique."}
          </p>
          <a href="/contact" className="btn-primary inline-flex mt-6">
            <LogIn className="w-4 h-4" /> {texts.forum_cta_label || "Demander un accès"}
          </a>
        </div>
      </section>
    </>
  );
}
