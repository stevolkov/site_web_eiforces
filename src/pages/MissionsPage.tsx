import { CheckCircle2, Target, ListChecks, Shield, BookOpen, GraduationCap, Users, Compass } from "lucide-react";
import PageTitle from "../components/layout/PageTitle";
import { useTextsStore, useMissionsStore } from "../content/store";

export default function MissionsPage() {
  const { texts } = useTextsStore();
  const { missions } = useMissionsStore();
  const formationObjectives = (texts.missions_formations_raw || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <>
      <PageTitle
        eyebrow={texts.missions_page_eyebrow || "Organisation"}
        title={texts.missions_page_title || "Missions et objectifs"}
        subtitle={texts.missions_page_subtitle || "Former, entraîner, recycler, perfectionner, rechercher : l'EIFORCES, une école à cinq missions."}
      />

      <section className="sec-pad">
        <div className="container-12 grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7">
            <h2 className="font-display text-2xl font-bold text-ink-900">
              {texts.missions_tasks_title || "Cinq missions principales"}
            </h2>
            <ul className="mt-6 space-y-3">
              {missions?.tasks?.map((t: string, i: number) => (
                <li key={i} className="flex gap-3 card p-4">
                  <CheckCircle2 className="w-6 h-6 text-primary-700 shrink-0" />
                  <span className="text-ink-700">{t}</span>
                </li>
              ))}
            </ul>
          </div>

          <aside className="lg:col-span-5">
            <div className="rounded bg-primary-900 text-white p-8">
              <div className="flex items-center gap-3 mb-3">
                <Target className="w-6 h-6 text-primary-200" />
                <h3 className="font-display font-bold text-xl">
                  {texts.missions_pillars_title || "Triple objectif"}
                </h3>
              </div>
              <ul className="space-y-3">
                {missions?.pillars?.map((p: any, i: number) => (
                  <li key={p.title} className="rounded bg-white/5 ring-1 ring-white/10 p-4">
                    <div className="font-semibold">{i + 1}. {p.title}</div>
                    <div className="text-sm text-white/80 mt-1">{p.desc}</div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 card p-6">
              <div className="flex items-center gap-2 mb-3 text-ink-700">
                <ListChecks className="w-5 h-5 text-primary-700" />
                <h3 className="font-display font-bold text-ink-900">
                  {texts.missions_formations_title || "Formation — objectifs concrets"}
                </h3>
              </div>
              <ul className="space-y-2 text-sm text-ink-600">
                {formationObjectives.map((objective, index) => {
                  const Icon = [Shield, BookOpen, GraduationCap, Users, Compass, CheckCircle2][index] || CheckCircle2;
                  return (
                    <li key={objective} className="flex items-start gap-2">
                      <Icon className="w-4 h-4 text-primary-700 shrink-0 mt-0.5" /> {objective}
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
