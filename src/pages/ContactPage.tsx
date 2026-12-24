import { useState } from "react";
import { Mail, Phone, MapPin, Send, AlertTriangle, ShieldCheck, Loader2 } from "lucide-react";
import PageTitle from "../components/layout/PageTitle";
import { useTextsStore } from "../content/store";
import {
  CONTACT_SUBJECTS,
  REPORT_CATEGORIES,
  submitContactMessage,
  submitReport,
  type FormActionResult,
} from "../lib/forms";

const EMPTY_FORM = { name: "", email: "", subject: "Information générale", message: "" };

export default function ContactPage() {
  const { texts } = useTextsStore();
  const [form, setForm] = useState(EMPTY_FORM);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<FormActionResult | null>(null);

  const [reportCategory, setReportCategory] = useState<string>(REPORT_CATEGORIES[0]);
  const [reporting, setReporting] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<FormActionResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setFeedback(null);
    const result = await submitContactMessage(form);
    setFeedback(result);
    setSending(false);
    if (result.ok) setForm(EMPTY_FORM);
  };

  const handleReport = async () => {
    if (reporting) return;
    setReporting(true);
    setReportFeedback(null);
    const result = await submitReport({ category: reportCategory });
    setReportFeedback(result);
    setReporting(false);
  };

  return (
    <>
      <PageTitle
        eyebrow={texts.contact_page_eyebrow || "Contact"}
        title={texts.contact_page_title || "Nous contacter"}
        subtitle={texts.contact_page_subtitle || "Siège social à Yaoundé / Ngousso — campus d'instruction à Awaé. Notre équipe vous répond dans les meilleurs délais."}
      />

      <section className="sec-pad">
        <div className="container-12 grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7">
            <h2 className="font-display font-bold text-2xl text-ink-900 mb-6">
              {texts.contact_form_title || "Envoyer un message"}
            </h2>
            {texts.contact_form_intro ? (
              <p className="text-sm text-ink-600 -mt-4 mb-5 max-w-2xl">{texts.contact_form_intro}</p>
            ) : null}
            <form
              onSubmit={handleSubmit}
              className="card p-6 space-y-4"
            >
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs uppercase tracking-widest text-ink-500">Nom complet</label>
                  <input
                    required
                    type="text"
                    name="name"
                    autoComplete="name"
                    maxLength={100}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="mt-1 w-full rounded bg-ink-50 px-4 py-2.5 ring-1 ring-ink-100 focus:ring-2 focus:ring-primary-300 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs uppercase tracking-widest text-ink-500">E-mail</label>
                  <input
                    required
                    type="email"
                    name="email"
                    autoComplete="email"
                    maxLength={254}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="mt-1 w-full rounded bg-ink-50 px-4 py-2.5 ring-1 ring-ink-100 focus:ring-2 focus:ring-primary-300 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest text-ink-500">Sujet</label>
                <select
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  className="mt-1 w-full rounded bg-ink-50 px-4 py-2.5 ring-1 ring-ink-100 focus:ring-2 focus:ring-primary-300 focus:outline-none"
                >
                  {CONTACT_SUBJECTS.map((subject) => (
                    <option key={subject}>{subject}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest text-ink-500">Message</label>
                <textarea
                  required
                  name="message"
                  rows={6}
                  maxLength={5000}
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="mt-1 w-full rounded bg-ink-50 px-4 py-2.5 ring-1 ring-ink-100 focus:ring-2 focus:ring-primary-300 focus:outline-none"
                />
              </div>
              <button type="submit" disabled={sending} className="btn-primary disabled:opacity-60 disabled:cursor-not-allowed">
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {sending ? "Envoi en cours…" : texts.contact_form_submit_label || "Envoyer le message"}
              </button>
              {feedback && (
                feedback.ok ? (
                  <div className="rounded bg-emerald-50 ring-1 ring-emerald-100 px-4 py-3 text-emerald-800 text-sm flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    {feedback.message}
                  </div>
                ) : (
                  <div role="alert" className="rounded bg-red-50 ring-1 ring-red-100 px-4 py-3 text-red-700 text-sm flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {feedback.message}
                  </div>
                )
              )}
            </form>
          </div>

          <aside className="lg:col-span-5 space-y-4">
            <InfoCard
              icon={MapPin}
              title={texts.contact_info_address_title || "Adresse"}
              lines={[texts.contact_address, texts.contact_campus, texts.contact_po_box]}
            />
            <InfoCard
              icon={Phone}
              title={texts.contact_info_phone_title || "Téléphone"}
              lines={[texts.contact_phone, texts.contact_phone_alt]}
            />
            <InfoCard
              icon={Mail}
              title={texts.contact_info_email_title || "E-mails"}
              lines={[texts.contact_email, texts.contact_email2]}
            />

            <div className="card p-5 bg-ink-50 border-l-4 border-l-ink-800 border-y-ink-200 border-r-ink-200">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-ink-800 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display font-bold text-ink-900">
                    {texts.contact_signal_title || "Signaler un incident"}
                  </h3>
                  <p className="text-sm text-ink-600 mt-1">
                    {texts.contact_report_description || "Comptes fictifs, arnaques ou contenus suspects ?"}
                  </p>
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value)}
                    className="mt-3 w-full rounded bg-white ring-1 ring-ink-200 px-3 py-2 text-sm"
                  >
                    {REPORT_CATEGORIES.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => { void handleReport(); }}
                    disabled={reporting}
                    className="btn-primary w-full justify-center mt-3 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {reporting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    {reporting ? "Envoi…" : texts.contact_report_submit_label || "Signaler"}
                  </button>
                  {reportFeedback && (
                    <p
                      role={reportFeedback.ok ? "status" : "alert"}
                      className={`mt-2 text-xs leading-relaxed ${reportFeedback.ok ? "text-emerald-700" : "text-red-600"}`}
                    >
                      {reportFeedback.message}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded overflow-hidden border border-ink-200 bg-ink-100">
              <div className="px-4 py-2.5 border-b border-ink-200 text-xs font-semibold text-ink-700">
                {texts.contact_map_title || "Nous trouver"}
              </div>
              <div className="h-48 grid place-items-center text-ink-400 text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" />{" "}
                  {texts.contact_map_caption || "Carte Google Maps — Awaé, Cameroun"}
                </span>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}

function InfoCard({ icon: Icon, title, lines }: { icon: any; title: string; lines: string[] }) {
  return (
    <div className="card p-5 flex gap-4">
      <div className="w-12 h-12 rounded bg-primary-50 text-primary-700 grid place-items-center shrink-0">
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <div className="text-xs uppercase tracking-widest text-ink-500">{title}</div>
        <ul className="mt-1 space-y-0.5 text-ink-800 text-sm">
          {lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </div>
    </div>
  );
}
