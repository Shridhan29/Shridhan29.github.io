import { type RefObject, useEffect, useState } from 'react'

/**
 * Which step of a pinned chapter the visitor is on: the chapter's scroll progress split into
 * `steps` equal parts. -1 when the chapter is not pinned (phones, the plain
 * view), and every highlight then shows as a normal list.
 */
export function useChapterStep(ref: RefObject<HTMLElement | null>, steps: number) {
  const [step, setStep] = useState(-1)
  useEffect(() => {
    const chapter = ref.current?.closest<HTMLElement>('[data-chapter]')
    if (!chapter) return
    const holder = chapter.querySelector<HTMLElement>('.chapter-frame')
    let frame = 0
    const update = () => {
      frame = 0
      // Pinned only where its frame is actually held (desktop, scene running).
      // Height alone is not enough: below desktop a chapter is an ordinary tall
      // block, and stepping it there hid content, which shortened the block.
      const held = !!holder && getComputedStyle(holder).position === 'sticky'
      const rect = chapter.getBoundingClientRect()
      const run = rect.height - window.innerHeight
      if (!held || run < window.innerHeight * 0.2) return setStep(-1)
      const progress = Math.min(1, Math.max(0, -rect.top / run))
      setStep(Math.min(steps - 1, Math.floor(progress * steps)))
    }
    const schedule = () => (frame ||= requestAnimationFrame(update))
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [ref, steps])
  return step
}
