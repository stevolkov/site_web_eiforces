import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, Mail } from "lucide-react";
import { isAdminAuthConfigured, signInAdmin } from "../../security/auth";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await signInAdmin(email, password);
      if (result.ok) {
        setPassword("");
        navigate("/admin", { replace: true });
        return;
      }
      if (result.reason === "not_configured") {
        setError("Supabase n'est pas configuré sur cet environnement (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).");
      } else if (result.reason === "not_admin") {
        setError("Ce compte n'a pas le rôle administrateur ou éditeur.");
      } else if (result.reason === "network") {
        setError("Connexion impossible. Vérifiez votre réseau puis réessayez.");
      } else {
        const code = result.code ?? "";
        const detail = (result.message ?? "").toLowerCase();
        if (code === "email_not_confirmed" || detail.includes("email not confirmed")) {
          setError(
            "Adresse e-mail non confirmée. Dans Supabase → Authentication → Users, confirmez ce compte (ou supprimez-le et recréez-le avec « Auto Confirm User »).",
          );
        } else if (detail.includes("invalid api key") || detail.includes("no api key")) {
          setError(
            "Clé Supabase invalide. Vérifiez VITE_SUPABASE_ANON_KEY et que l'URL et la clé viennent du même projet Supabase.",
          );
        } else if (code === "over_request_rate_limit" || detail.includes("rate limit")) {
          setError("Trop de tentatives de connexion. Patientez quelques minutes puis réessayez.");
        } else if (code === "invalid_credentials" || detail.includes("invalid login credentials")) {
          setError("E-mail ou mot de passe incorrect (vérifiez le compte dans Supabase → Authentication → Users).");
        } else {
          setError("Identifiants incorrects." + (result.message ? ` (${result.message})` : ""));
        }
      }
    } catch {
      setError("Impossible de vérifier les identifiants. Réessayez.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 grid place-items-center p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
        <div className="bg-gray-900 text-white p-6 text-center border-b border-gray-800">
          <div className="text-xs font-mono text-blue-500 uppercase tracking-widest font-bold mb-2">Espace Restreint</div>
          <h1 className="text-2xl font-display font-bold">Portail Administration</h1>
        </div>

        <form onSubmit={handleLogin} className="p-6 sm:p-8 space-y-5">
          {!isAdminAuthConfigured() && (
            <div className="p-3 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-xs leading-relaxed">
              Supabase n'est pas configuré. Ajoutez <code>VITE_SUPABASE_URL</code> et{" "}
              <code>VITE_SUPABASE_ANON_KEY</code> dans <code>.env.local</code>, puis relancez le serveur.
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-md bg-red-50 text-red-600 border border-red-200 text-sm">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="admin-email" className="block text-xs uppercase tracking-wider text-gray-500 font-semibold mb-1.5">Adresse e-mail</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Mail className="h-4 w-4 text-gray-400" />
              </div>
              <input
                id="admin-email"
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="prenom.nom@eiforces.gov.cm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs uppercase tracking-wider text-gray-500 font-semibold mb-1.5">Mot de passe</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Lock className="h-4 w-4 text-gray-400" />
              </div>
              <input
                id="admin-password"
                name="password"
                type="password"
                required
                maxLength={256}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button type="submit" disabled={submitting}
            className="w-full rounded-md bg-blue-600 text-white font-semibold py-2.5 text-sm hover:bg-blue-700 transition disabled:opacity-60 disabled:cursor-not-allowed">
            {submitting ? "Vérification…" : "Se connecter"}
          </button>
        </form>
      </div>
    </div>
  );
}
