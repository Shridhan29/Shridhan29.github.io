import { projects, type Project } from '@/data/projects'
import { Section } from '@/dom/ui/Section'
import { useRef } from 'react'
import { useChapterStep } from '@/dom/motion/useChapterStep'
import { Gallery, ScreensButton } from '@/dom/ui/Gallery'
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
 * always reachable without it: the strip below on phones and in the plain
 * view, the lightbox from "All screens" on desktop.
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

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="max-w-[72ch] space-y-3">
      {items.map((h) => (
        <li key={h.slice(0, 24)} className="flex gap-3 text-[0.9rem] leading-relaxed text-mist">
          <span aria-hidden className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-line-strong" />
          {h}
        </li>
      ))}
    </ul>
  )
}

function Detail({ project }: { project: Project }) {
  return (
    <details className="group rounded-xl border border-line bg-void/40 transition-colors open:border-line-strong">
      {/* Says what it does, in words: a rotating + read as a "close" ×. */}
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 rounded-xl px-5 py-4 transition-colors hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
        <span className="font-mono text-xs tracking-[0.14em] whitespace-nowrap text-bone uppercase">
          Engineering detail
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs whitespace-nowrap text-accent-soft transition-colors group-hover:border-accent">
          <span className="group-open:hidden">Show details</span>
          <span className="hidden group-open:inline">Hide details</span>
          <svg
            aria-hidden
            viewBox="0 0 12 12"
            className="size-3 transition-transform group-open:rotate-180"
          >
            <path
              d="M2.5 4.5 6 8l3.5-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </summary>
      <div className="px-5 pt-1 pb-5">
        <Bullets items={project.depth} />
      </div>
    </details>
  )
}

/**
 * A project as a chapter. On desktop with the 3D scene, the chapter pins for a
 * few screens of scroll: the text on the left, the project's 3D object filling
 * the right, turning and playing its real screens as the highlights step past.
 * Elsewhere it is an ordinary card with the screenshot strip.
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

            {(project.links.length > 0 || stage) && (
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
                {stage && (
                  <li className="chapter-only">
                    <ScreensButton project={project} />
                  </li>
                )}
              </ul>
            )}
          </div>
          {stage && <Stage stage={stage} />}
        </div>
      </div>

      <div className="chapter-after mt-10">
        <Detail project={project} />
        <div className={`mt-10 border-t border-line pt-8 ${stage ? 'chapter-gallery' : ''}`}>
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
