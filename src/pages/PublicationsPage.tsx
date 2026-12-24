import { FileText, Download, FileSearch, ClipboardList, Mail, Camera } from "lucide-react";
import PageTitle from "../components/layout/PageTitle";
import { usePublicationsStore, useDocumentsStore, useTextsStore } from "../content/store";
import {
  DOCUMENT_CATEGORY_LABELS,
  formatPdfSize,
  usePublishedDocuments,
} from "../content/documentsStore";
import { sanitizeExternalUrl, sanitizeMediaUrl } from "../security/url";
import { Link } from "react-router-dom";

export default function PublicationsPage() {
  const { publications } = usePublicationsStore();
  const { documents } = useDocumentsStore();
  const { documents: pdfDocuments } = usePublishedDocuments({ publicOnly: true });
  const { texts } = useTextsStore();
  const officialDocuments = documents.filter((doc: any) => doc.category === "officiel");
  const publishedOfficialPdfs = pdfDocuments.filter((doc) => doc.category === "officiel");
  const catalogPdfs = pdfDocuments.filter((doc) => doc.category !== "officiel" && doc.category !== "formation");

  return (
    <>
      <PageTitle
        eyebrow="Bibliothèque & Production scientifique"
        title={texts.publications_page_title || "Publications & Revues de l'EIFORCES"}
        subtitle={
          texts.publications_page_subtitle ||
          "VIGIE, RASI, Notes d'éclairage, actes de colloques — toute la production mise à jour par le CRD."
        }
      />

      <section className="sec-pad">
        <div className="container-12 grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8 space-y-8">
            <h2 className="font-display font-bold text-2xl text-ink-900 border-b pb-3 flex items-center gap-2">
              <FileSearch className="w-6 h-6 text-primary-700" />
              Catalogue des publications officielles ({catalogPdfs.length + publications.length})
            </h2>

            {catalogPdfs.length > 0 && (
              <div className="space-y-6">
                {catalogPdfs.map((doc) => {
                  const safePdf = sanitizeExternalUrl(doc.pdf_url, "");
                  const safeCover = doc.cover_image_url ? sanitizeMediaUrl(doc.cover_image_url) : "";
                  const sizeLabel = formatPdfSize(doc.file_size_bytes);
                  return (
                    <article
                      key={doc.id}
                      className="card p-6 bg-white border border-gray-200 shadow-sm rounded-lg hover:border-primary-300 transition flex flex-col sm:flex-row gap-5"
                    >
                      {safeCover && (
                        <img
                          src={safeCover}
                          alt={doc.title}
                          className="w-full sm:w-28 h-40 sm:h-36 object-cover rounded border border-gray-200 shrink-0"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                          <span className="pill bg-primary-100 text-primary-800 font-bold uppercase text-xs">
                            {DOCUMENT_CATEGORY_LABELS[doc.category] || doc.category}
                          </span>
                          <span className="text-xs text-gray-500 font-mono">
                            {new Date(doc.published_at).toLocaleDateString("fr-FR", {
                              day: "2-digit",
                              month: "long",
                              year: "numeric",
                            })}
                            {sizeLabel ? ` · PDF (${sizeLabel})` : ""}
                          </span>
                        </div>

                        <h3 className="font-display font-bold text-xl text-ink-900 mb-2">
                          {doc.title}
                        </h3>

                        <p className="text-sm text-gray-700 leading-relaxed mb-4">
                          {doc.description || "Aucune description fournie."}
                        </p>

                        {safePdf ? (
                          <a
                            href={safePdf}
                            target="_blank"
                            rel="noopener noreferrer"
                            download
                            className="inline-flex items-center gap-2 text-xs font-bold text-primary-700 hover:text-primary-900 uppercase tracking-wider"
                          >
                            <Download className="w-4 h-4" /> Télécharger le document complet (PDF)
                          </a>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <div className="space-y-6">
              {publications.map((pub: any, index: number) => (
                <div key={index} className="card p-6 bg-white border border-gray-200 shadow-sm rounded-lg hover:border-primary-300 transition">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                    <span className="pill bg-primary-100 text-primary-800 font-bold uppercase text-xs">
                      {pub.type || "Publication"}
                    </span>
                    <span className="text-xs text-gray-500 font-mono">
                      Dernière mise à jour
                    </span>
                  </div>

                  <h3 className="font-display font-bold text-xl text-ink-900 mb-2">
                    {pub.title}
                  </h3>

                  <p className="text-sm text-gray-700 leading-relaxed mb-4">
                    {pub.desc || pub.excerpt || "Aucune description fournie."}
                  </p>

                  {sanitizeExternalUrl(pub.url, "") ? (
                    <a
                      href={sanitizeExternalUrl(pub.url, "")}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-xs font-bold text-primary-700 hover:text-primary-900 uppercase tracking-wider"
                    >
                      <Download className="w-4 h-4" /> Télécharger le document complet (PDF)
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-ink-400 uppercase tracking-wider">
                      <Download className="w-4 h-4" /> Document bientôt disponible en ligne
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <aside className="lg:col-span-4 space-y-4">
            <div className="card p-5 bg-white border border-gray-200 rounded-lg">
              <h3 className="font-display font-bold text-ink-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary-700" />
                {texts.publications_officiels_title || "Documents officiels & Réglementations"}
              </h3>
              <ul className="text-sm mt-3 space-y-2">
                {publishedOfficialPdfs.map((doc) => {
                  const href = sanitizeExternalUrl(doc.pdf_url, "");
                  if (!href) return null;
                  return (
                    <li key={doc.id}>
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        className="text-primary-700 hover:text-primary-900 font-medium inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" /> {doc.title}
                      </a>
                    </li>
                  );
                })}
                {officialDocuments.map((doc: any) => {
                  const href = sanitizeExternalUrl(doc.url, "");
                  const Icon = /décret/i.test(doc.type || "") ? FileText : ClipboardList;
                  return (
                    <li key={doc.id || doc.label}>
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-ink-700 hover:text-primary-700 inline-flex items-center gap-1.5"
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" /> {doc.label}
                        </a>
                      ) : (
                        <span className="text-ink-500 inline-flex items-center gap-1.5">
                          <Icon className="w-3.5 h-3.5 shrink-0" /> {doc.label}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="card p-5 bg-primary-50 border border-primary-100 rounded-lg">
              <h3 className="font-display font-bold text-ink-900 flex items-center gap-2">
                <Mail className="w-5 h-5 text-primary-700" />
                {texts.publications_abonnement_title || "S'abonner aux bulletins du CRD"}
              </h3>
              <p className="text-sm text-ink-700 mt-2">
                {texts.publications_abonnement_text ||
                  "Recevez chaque trimestre les analyses stratégiques et revues VIGIE directement par e-mail."}
              </p>
              <a href="#footer-newsletter" className="btn-primary w-full justify-center mt-4 text-sm font-semibold flex items-center gap-2">
                <Download className="w-4 h-4" /> S&apos;abonner à la revue
              </a>
            </div>

            <Link to="/mediatheque" className="card p-5 block hover:border-primary-300 bg-white border border-gray-200 rounded-lg">
              <h3 className="font-display font-bold text-ink-900 flex items-center gap-2">
                <Camera className="w-5 h-5 text-primary-700" /> Médiathèque
              </h3>
              <p className="text-sm text-ink-600 mt-1">
                Photos, vidéos, cérémonies, reportages.
              </p>
            </Link>
          </aside>
        </div>
      </section>
    </>
  );
}
