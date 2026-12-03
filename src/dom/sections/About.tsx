import { profile } from '@/data/profile'
import { Section } from '@/dom/ui/Section'
import { WordScrub } from '@/dom/motion/WordScrub'
import { CAN_RENDER_3D } from '@/tier'

export function About() {
  return (
    <Section
      id="about"
      label="About"
      title="Software that has to survive contact with the real world."
      accent="the real world."
    >
      {/* data-chapter: the diagram plays its request path over the time the
          visitor spends reading this block, while its stage holds still. */}
      <div
        data-chapter
        className="grid gap-10 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:gap-16 xl:gap-24"
      >
        <div className="measure space-y-5 text-[0.95rem] leading-relaxed text-mist xl:text-base">
          {/* The opening paragraph lights up word by word as it is read. */}
          <p className="scrub-view text-base text-bone/90 xl:text-lg">
            <WordScrub text={profile.about[0]} />
          </p>
          {profile.about.slice(1).map((p) => (
            <p key={p.slice(0, 24)}>{p}</p>
          ))}
        </div>
        {/* On desktop the hero already shows the stats, so this column is free: the
            L4 Core layer draws into it. Decorative, so hidden from assistive tech. */}
        {CAN_RENDER_3D && (
          <div
            data-stage="core"
            aria-hidden
            className="hidden h-[min(72vh,640px)] min-h-[380px] lg:sticky lg:top-24 lg:block scene-off:hidden"
          />
        )}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-8 self-start lg:hidden">
          {profile.stats.map((s) => (
            <div key={s.label}>
              <dt className="sr-only">{s.label}</dt>
              <dd>
                <span className="font-mono text-2xl text-bone">{s.value}</span>
                <span className="mt-1 block text-xs text-mist">{s.label}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Section>
  )
}
