import { supabase } from "./supabase";
import { clampText, isValidEmail } from "./validation";

export type FormActionResult =
  | { ok: true; message: string }
  | { ok: false; code: "not_configured" | "invalid" | "network"; message: string };

export const CONTACT_SUBJECTS = [
  "Information générale",
  "Concours & admissions",
  "Coopération / Partenariat",
  "Demande de presse",
  "Recherche / Publications",
] as const;

export const REPORT_CATEGORIES = ["Comptes fictifs", "Arnaques", "Contenus suspects"] as const;

function notConfigured(): FormActionResult {
  return {
    ok: false,
    code: "not_configured",
    message: "Le service en ligne n'est pas encore configuré. Merci de nous écrire par e-mail ou téléphone.",
  };
}

function invalid(message: string): FormActionResult {
  return { ok: false, code: "invalid", message };
}

export async function submitContactMessage(input: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<FormActionResult> {
  if (!supabase) return notConfigured();

  const name = clampText(input.name, 100);
  const email = isValidEmail(input.email);
  const subject = clampText(input.subject, 120);
  const message = clampText(input.message, 5000);

  if (!name) return invalid("Merci d'indiquer votre nom complet.");
  if (!email) return invalid("Merci d'indiquer une adresse e-mail valide.");
  if (!subject) return invalid("Merci de préciser le sujet de votre message.");
  if (!message) return invalid("Merci de rédiger votre message.");

  try {
    const { error } = await supabase.from("contact_messages").insert({ name, email, subject, message });
    if (error) {
      return { ok: false, code: "network", message: "Impossible d'envoyer le message pour le moment. Merci de réessayer." };
    }
    return { ok: true, message: "Message envoyé — l'équipe EIFORCES reviendra vers vous très prochainement." };
  } catch {
    return { ok: false, code: "network", message: "Impossible d'envoyer le message pour le moment. Merci de réessayer." };
  }
}

export async function submitReport(input: { category: string; details?: string }): Promise<FormActionResult> {
  if (!supabase) return notConfigured();

  const category = clampText(input.category, 80);
  const details = clampText(input.details ?? "", 2000);
  if (!category) return invalid("Merci de choisir un motif de signalement.");

  try {
    const { error } = await supabase.from("reports").insert({ category, details: details || null });
    if (error) {
      return { ok: false, code: "network", message: "Impossible d'enregistrer le signalement pour le moment. Merci de réessayer." };
    }
    return { ok: true, message: "Signalement enregistré. Merci de contribuer à la sécurité de la communauté." };
  } catch {
    return { ok: false, code: "network", message: "Impossible d'enregistrer le signalement pour le moment. Merci de réessayer." };
  }
}

export async function subscribeNewsletter(rawEmail: string): Promise<FormActionResult> {
  if (!supabase) return notConfigured();

  const email = isValidEmail(rawEmail);
  if (!email) return invalid("Merci d'indiquer une adresse e-mail valide.");

  try {
    const { error } = await supabase.from("newsletter_subscribers").insert({ email });
    if (error) {
      if (error.code === "23505") {
        return { ok: true, message: "Cette adresse est déjà inscrite à nos communiqués." };
      }
      return { ok: false, code: "network", message: "Inscription impossible pour le moment. Merci de réessayer." };
    }
    return { ok: true, message: "Inscription enregistrée. Vous recevrez nos communiqués et publications." };
  } catch {
    return { ok: false, code: "network", message: "Inscription impossible pour le moment. Merci de réessayer." };
  }
}
