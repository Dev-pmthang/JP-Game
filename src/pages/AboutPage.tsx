import { useContent } from '../app/providers/ContentProvider';
import { PageShell } from '../components/common/PageShell';
import { useT } from '../localization/useT';

export function AboutPage() {
  const { t } = useT();
  const content = useContent();
  const sections = [
    { title: t.about.statusTitle, body: t.about.status },
    { title: t.about.contentTitle, body: t.about.content },
    { title: t.about.dataTitle, body: t.about.data },
    { title: t.about.techTitle, body: t.about.tech },
  ];

  return (
    <PageShell title={t.about.title} backTo="/">
      <div className="panel max-w-3xl rounded-xl p-5 sm:p-8">
        <p className="mb-6 text-lg text-slate-100">{t.about.intro}</p>
        {sections.map((section) => (
          <section key={section.title} className="mb-5">
            <h2 className="mb-1 text-base font-bold uppercase tracking-wider text-neon-cyan">{section.title}</h2>
            <p className="text-slate-300">{section.body}</p>
          </section>
        ))}
        <p className="text-sm text-slate-400">{t.about.contentVersion(content.contentVersion)}</p>
      </div>
    </PageShell>
  );
}
