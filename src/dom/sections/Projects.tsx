import { projects, type Project } from '@/data/projects'
import { Section } from '@/dom/ui/Section'
import { useRef } from 'react'
import { useChapterStep } from '@/dom/motion/useChapterStep'
import { Gallery } from '@/dom/ui/Gallery'
import { Reel } from './Reel'
import { CAN_RENDER_3D } from '@/tier'

/** Projects a 3D layer illustrates on desktop, and the stage it draws into. */
type StageName = 'device' | 'surface' | 'ground-pos' | 'ground-kiosk'

const STAGES: Partial<Record<string, StageName>> = {
  truuna: 'device', // L1: one phone
  aashman: 'surface', // L2: layered browser panes
  dms: 'ground-pos', // L3: POS terminal and Raspberry Pi
  urja: 'ground-kiosk', // L3: free-standing kiosk
}

/**
 * The 3D stage: an empty, decorative box the project's layer draws into on
 * desktop, filling the pinned chapter beside the text. The screenshots are
 * always in the strip below the chapter, at every width.
 */
function Stage({ stage }: { stage: StageName }) {
  return (
    <div
      data-stage={stage}
      aria-hidden
      className="chapter-stage hidden lg:block scene-off:hidden"
    />
  )
}

/**
 * Highlights. In a pinned chapter they play one at a time as the visitor
 * scrolls, in step with the screens on the 3D device; all of them stay in the
 * document, so assistive tech and search read the full list.
 */
function Highlights({ items }: { items: string[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const step = useChapterStep(ref, items.length)
  const ticker = step >= 0
  return (
    <div ref={ref} className="highlights" data-ticker={ticker || undefined}>
      <h4 className="mb-4 flex items-center gap-3 font-mono text-xs tracking-[0.16em] text-mist uppercase">
        Highlights
        {ticker && (
          <span aria-hidden className="flex items-center gap-3 tracking-normal">
            <span className="text-accent-soft">
              {String(step + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
            </span>
            <span className="flex gap-1">
              {items.map((h, i) => (
                <span
                  key={h.slice(0, 24)}
                  className={`h-0.5 w-5 rounded-full transition-colors ${
                    i <= step ? 'bg-accent' : 'bg-line-strong'
                  }`}
                />
              ))}
            </span>
          </span>
        )}
      </h4>
      <ul className="highlights-list max-w-[72ch] space-y-3">
        {items.map((h, i) => (
          <li
            key={h.slice(0, 24)}
            data-active={(ticker && i === step) || undefined}
            className="flex gap-3 text-[0.95rem] leading-relaxed text-bone/85"
          >
            <span aria-hidden className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-accent" />
            {h}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * The engineering detail: always in the page, each point rising into view in
 * turn as the visitor scrolls to it (`.rise`), so nothing waits on a click.
 */
function Detail({ project }: { project: Project }) {
  return (
    <section className="tilt-in rounded-xl border border-line bg-void/40 px-5 py-5">
      <h4 className="mb-4 font-mono text-xs tracking-[0.14em] text-bone uppercase">
        Engineering detail
      </h4>
      <ul className="max-w-[72ch] space-y-3">
        {project.depth.map((h, i) => (
          <li
            key={h.slice(0, 24)}
            style={{ '--d': i * 0.5 } as React.CSSProperties}
            className="rise flex gap-3 text-[0.9rem] leading-relaxed text-mist"
          >
            <span
              aria-hidden
              className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-line-strong"
            />
            {h}
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * A project as a chapter. On desktop with the 3D scene, the chapter pins for a
 * few screens of scroll: the text on the left, the project's 3D object filling
 * the right, turning and playing its real screens as the highlights step past.
 * Below the chapter, at every width: the engineering detail and every
 * screenshot in the strip. Elsewhere it is an ordinary card.
 */
function ProjectCard({ project, index }: { project: Project; index: number }) {
  const stage = CAN_RENDER_3D ? STAGES[project.id] : undefined
  return (
    <article
      id={project.id}
      className={`reveal scroll-mt-24 ${stage ? 'card chapter-card' : 'card'} p-5 sm:p-8 md:p-10 xl:p-14`}
    >
      <div
        data-chapter={stage ? '' : undefined}
        className={stage ? 'chapter' : undefined}
        style={
          stage ? ({ '--steps': project.highlights.length } as React.CSSProperties) : undefined
        }
      >
        <div className={stage ? 'chapter-frame' : undefined}>
          <div className="min-w-0">
            <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="font-mono text-xs tracking-[0.2em] text-accent-soft">
                {String(index + 1).padStart(2, '0')}
                <span className="text-mist"> / {String(projects.length).padStart(2, '0')}</span>
              </span>
              {project.featured && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-ember/40 bg-ember/10 px-2.5 py-0.5 font-mono text-[0.65rem] tracking-wider text-ember uppercase">
                  <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-ember" />
                  Live on Google Play
                </span>
              )}
            </header>
            <h3 className="t-project mt-5 font-semibold">{project.name}</h3>
            <p className="mt-2 text-[0.95rem] font-medium text-accent-soft">{project.tagline}</p>
            <p className="mt-4 leading-relaxed text-mist">{project.hook}</p>

            <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 border-t border-line pt-5 text-sm">
              <dt className="font-mono text-xs tracking-[0.14em] text-mist uppercase">Period</dt>
              <dd className="text-bone/90">{project.period}</dd>
              <dt className="font-mono text-xs tracking-[0.14em] text-mist uppercase">Role</dt>
              <dd className="text-bone/90">{project.role}</dd>
            </dl>

            <div className="mt-7">
              <Highlights items={project.highlights} />
            </div>

            <ul className="mt-7 flex flex-wrap gap-2" aria-label="Stack">
              {project.stack.map((s) => (
                <li key={s} className="chip">
                  {s}
                </li>
              ))}
            </ul>

            {project.links.length > 0 && (
              <ul className="mt-7 flex flex-wrap gap-3">
                {project.links.map((l) => (
                  <li key={l.href}>
                    <a
                      href={l.href}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="btn btn-ghost"
                    >
                      {l.label} <span className="link-arrow">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {stage && <Stage stage={stage} />}
        </div>
      </div>

      <div className="chapter-after mt-10">
        <Detail project={project} />
        <div className={`mt-10 border-t border-line pt-8`}>
          <Gallery project={project} />
        </div>
      </div>
    </article>
  )
}

export function Projects() {
  return (
    <Section
      id="work"
      label="Work"
      title="Four things I built and shipped."
      accent="built and shipped."
    >
      <Reel />
      <div className="space-y-8 md:space-y-12">
        {projects.map((p, i) => (
          <ProjectCard key={p.id} project={p} index={i} />
        ))}
      </div>
    </Section>
  )
}
