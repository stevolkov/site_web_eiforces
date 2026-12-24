import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
type QuickLinkColumn = {
  id: string;
  title: string;
  links: { label: string; href: string }[];
};

const FIXED_QUICK_LINKS: QuickLinkColumn[] = [
  {
    id: "links-1",
    title: "Formations",
    links: [
      { label: "Enseignement fondamental", href: "/formations#fondamental" },
      { label: "Enseignement supérieur", href: "/formations#superieur" },
      { label: "Enseignement thématique", href: "/formations#thematique" },
    ],
  },
  {
    id: "links-2",
    title: "Coopération",
    links: [
      { label: "Partenariats bilatéraux", href: "/cooperation#bilaterale" },
      { label: "Partenariats multilatéraux", href: "/cooperation#multilaterale" },
      { label: "Autres partenariats", href: "/cooperation#autres" },
    ],
  },
  {
    id: "links-3",
    title: "Services en ligne",
    links: [
      { label: "Bibliothèque virtuelle", href: "/mediatheque" },
      { label: "Forum", href: "/forum" },
      { label: "Conseils pratiques", href: "/publications" },
    ],
  },
];

export default function QuickLinks() {
  const columns = FIXED_QUICK_LINKS;

  if (columns.length === 0) return null;

  return (
    <section className="bg-white border-y border-blue-100 sec-pad !py-10">
      <div className="container-12 grid sm:grid-cols-3 gap-8">
        {columns.map((col, index) => (
          <div key={col.id || `${col.title}-${index}`}>
            <h3 className="font-display font-bold text-black mb-3">{col.title}</h3>
            <ul className="space-y-2">
              {(col.links || []).map((item, itemIndex) => {
                const label = (item.label || "").trim();
                const href = (item.href || "").trim();
                if (!label || !href) return null;
                const isExternal = /^https?:\/\//i.test(href);
                const isInternal = href.startsWith("/");
                return (
                  <li key={`${href}-${itemIndex}`}>
                    {isInternal ? (
                      <Link
                        to={href}
                        className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800"
                      >
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" /> {label}
                      </Link>
                    ) : isExternal ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800"
                      >
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" /> {label}
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-sm text-black/70">
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" /> {label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
