import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { isAdminAuthConfigured, signInAdmin } from "../../security/auth";
import { Alert, Button, TextField } from "./ui";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
        setError("La connexion n'est pas configurée sur cet environnement. Contactez l'administrateur technique.");
      } else if (result.reason === "not_admin") {
        setError("Ce compte n'a pas le rôle administrateur ou éditeur.");
      } else if (result.reason === "network") {
        setError("Connexion impossible. Vérifiez votre réseau puis réessayez.");
      } else {
        const code = result.code ?? "";
        const detail = (result.message ?? "").toLowerCase();
        if (code === "email_not_confirmed" || detail.includes("email not confirmed")) {
          setError("Adresse e-mail non confirmée. Contactez l'administrateur technique pour activer ce compte.");
        } else if (detail.includes("invalid api key") || detail.includes("no api key")) {
          setError("La configuration de connexion est invalide. Contactez l'administrateur technique.");
        } else if (code === "over_request_rate_limit" || detail.includes("rate limit")) {
          setError("Trop de tentatives de connexion. Patientez quelques minutes puis réessayez.");
        } else if (code === "invalid_credentials" || detail.includes("invalid login credentials")) {
          setError("E-mail ou mot de passe incorrect.");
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
    <div className="adm-scope flex min-h-screen flex-col items-center justify-center bg-[#f6f7f9] px-4 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#e5e8ee] bg-white p-2 shadow-sm">
            <img src="/logo.png" alt="EIFORCES" className="h-full w-full object-contain" />
          </div>
          <p className="text-[12.5px] font-medium text-ink-500">EIFORCES · Administration</p>
          <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
            Connexion à l'espace de gestion
          </h1>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-ink-500">
            Saisissez vos identifiants pour gérer les contenus du site.
          </p>
        </div>

        <div className="adm-panel p-5 sm:p-6">
          {!isAdminAuthConfigured() && (
            <Alert variant="warning" className="mb-4">
              La connexion n'est pas configurée sur cet environnement. Contactez l'administrateur technique.
            </Alert>
          )}

          {error && (
            <Alert variant="error" className="mb-4">
              {error}
            </Alert>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <TextField
              id="admin-email"
              label="Adresse e-mail"
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom.nom@eiforces.gov.cm"
              disabled={submitting}
            />

            <div className="adm-field">
              <label className="adm-label" htmlFor="admin-password">
                Mot de passe
                <span className="ml-0.5 text-red-700" aria-hidden="true">
                  *
                </span>
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  maxLength={256}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Votre mot de passe"
                  disabled={submitting}
                  className="adm-input pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute inset-y-0 right-1 flex w-8 items-center justify-center rounded text-ink-500 transition-colors hover:text-ink-800"
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" variant="primary" loading={submitting} className="mt-1 w-full">
              {submitting ? "Vérification…" : "Se connecter"}
            </Button>
          </form>
        </div>

        <div className="mt-5 flex flex-col items-center gap-2 text-center text-[12.5px] text-ink-500 sm:flex-row sm:justify-between sm:text-left">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-medium text-ink-600 transition-colors hover:text-[#1739aa]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Retour au site public
          </Link>
          <span>Accès réservé aux administrateurs et éditeurs.</span>
        </div>
      </div>
    </div>
  );
}
