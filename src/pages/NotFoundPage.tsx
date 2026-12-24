import { Link } from "react-router-dom";
import { Home } from "lucide-react";
import { useTextsStore } from "../content/store";

export default function NotFoundPage() {
  const { texts } = useTextsStore();
  return (
    <section className="min-h-[70vh] grid place-items-center">
      <div className="text-center px-6">
        <h1 className="font-display font-bold text-6xl sm:text-7xl text-primary-700">404</h1>
        <p className="text-ink-700 mt-3 text-lg">{texts.notfound_title || "Page introuvable"}</p>
        <p className="text-ink-500 mt-1 text-sm">
          {texts.notfound_text || "La page que vous recherchez n'existe pas ou a été déplacée."}
        </p>
        <Link to="/" className="btn-primary inline-flex mt-6">
          <Home className="w-4 h-4" /> {texts.notfound_cta || "Retour à l'accueil"}
        </Link>
      </div>
    </section>
  );
}
