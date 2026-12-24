import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { isAdminAuthConfigured, signInAdmin, signOutAdmin, verifyAdmin, type Challenge } from "../../security/auth";
import { Alert, Button, TextField } from "./ui";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState("");
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      if (challenge) {
        await verifyAdmin(challenge.id, code);
        window.location.replace("/admin");
      } else {
        const next = await signInAdmin(email, password);
        if (next) setChallenge(next);
        else window.location.replace("/admin");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible.");
    } finally {
      setCode("");
      setPassword("");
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
            {challenge ? "Confirmez votre identité avec votre application d’authentification." : "Saisissez vos identifiants pour gérer les contenus du site."}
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
            {challenge ? (
              <div className="space-y-3 text-sm">
                <label className="adm-label" htmlFor="admin-code">Code à 6 chiffres</label>
                <input id="admin-code" className="adm-input" required autoFocus inputMode="numeric"
                  maxLength={6} pattern="[0-9]{6}" autoComplete="one-time-code" value={code}
                  onChange={e => setCode(e.target.value.replace(/\D/g, ""))} />
                <button type="button" disabled={submitting} className="text-blue-800" onClick={async () => {
                  setSubmitting(true);
                  try { await signOutAdmin(); } finally { setChallenge(null); setCode(""); setError(null); setSubmitting(false); }
                }}>Recommencer la connexion</button>
              </div>
            ) : <>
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
                  className="adm-input adm-input-action"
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

            </>}
            <Button type="submit" variant="primary" loading={submitting} className="mt-1 w-full">
              {submitting ? "Vérification…" : challenge ? "Vérifier le code" : "Se connecter"}
            </Button>
          </form>
        </div>

        <div className="mt-5 flex flex-col items-center gap-1.5 text-center text-[12.5px] text-ink-500">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-ink-600 transition-colors hover:text-[#1739aa]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Retour au site public
          </Link>
          <span>Accès réservé aux administrateurs et aux éditeurs.</span>
        </div>
      </div>
    </div>
  );
}
