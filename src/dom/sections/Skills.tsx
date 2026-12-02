import { type CSSProperties, useRef } from 'react'
import { skills } from '@/data/skills'
import { Section } from '@/dom/ui/Section'
import { useChapterStep } from '@/dom/motion/useChapterStep'
import { CAN_RENDER_3D } from '@/tier'

/**
 * The toolkit. On desktop with the 3D scene it is a pinned chapter: the skill
 * globe fills the right, and as the visitor scrolls each group in turn is
 * brought to the front of the globe and shown in full beside it. Elsewhere,
 * and for assistive tech always, it is the grid of every group.
 */
export function Skills() {
  const list = useRef<HTMLDivElement>(null)
  const step = useChapterStep(list, skills.length)
  const ticker = step >= 0

  return (
    <Section id="skills" label="Toolkit" title="What I reach for." accent="reach for.">
      <div
        data-chapter={CAN_RENDER_3D ? '' : undefined}
        className={CAN_RENDER_3D ? 'chapter chapter-short' : undefined}
        style={CAN_RENDER_3D ? ({ '--steps': skills.length } as CSSProperties) : undefined}
      >
        <div className={CAN_RENDER_3D ? 'chapter-frame' : undefined}>
          <div ref={list} className="skills" data-ticker={ticker || undefined}>
            {ticker && (
              // The group names as an index, the current one lit. Decorative: the
              // cards below carry the same names as headings.
              <ol aria-hidden className="mb-8 space-y-1.5">
                {skills.map((s, i) => (
                  <li
                    key={s.group}
                    className={`flex items-center gap-3 font-mono text-xs tracking-[0.16em] uppercase transition-colors ${
                      i === step ? 'text-bone' : 'text-mist/60'
                    }`}
                  >
                    <span
                      className={`h-px transition-all ${i === step ? 'w-8 bg-accent' : 'w-3 bg-line-strong'}`}
                    />
                    {s.group}
                  </li>
                ))}
              </ol>
            )}
            {/* Seven groups: two columns, then four, where the odd last card spans
                two columns rather than stretching across a whole row. */}
            <div className="skills-cards grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-5">
              {skills.map((s, i) => (
                <div
                  key={s.group}
                  data-active={(ticker && i === step) || undefined}
                  style={{ '--d': i % 4 } as CSSProperties}
                  className="card card-lift rise rounded-2xl p-5 sm:last:odd:col-span-2 md:p-6"
                >
                  <h3 className="mb-4 font-mono text-xs tracking-[0.16em] text-accent-soft uppercase">
                    {s.group}
                  </h3>
                  <ul className="flex flex-wrap gap-2">
                    {s.items.map((item) => (
                      <li key={item} className="chip">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          {CAN_RENDER_3D && (
            <div
              data-stage="toolkit"
              aria-hidden
              className="chapter-stage hidden lg:block scene-off:hidden"
            />
          )}
        </div>
      </div>
    </Section>
  )
}
