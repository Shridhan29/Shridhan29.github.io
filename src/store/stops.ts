import { LAYERS } from '@/canvas/layers'

/**
 * Maps document scroll onto the camera journey, so each layer arrives with its
 * content rather than at an even fraction of the page. Articles are not evenly
 * spaced — at 1440 px TRUUNA starts at 4% of the scroll and About at 62% — so a
 * linear mapping showed the TRUUNA phone while the aashman.in article was on
 * screen.
 *
 * Journey 0..1 has layer i at exactly i / (n - 1), matching the camera curve's
 * control points. Between two stops it is linear in scroll distance.
 */

/** A layer arrives when its content's top is this far down the viewport. */
const ARRIVE_AT = 0.25

/**
 * Where each layer is fully in view, in px of document scroll: it arrives at
 * `arrive` and holds until `leave`. A layer holds while one of its project
 * chapters is pinned (`[data-chapter]` taller than the viewport), so the scene
 * stays with the project being read and travels only between chapters.
 * Both are non-decreasing across layers, and `arrive <= leave`.
 */
export type Stop = { arrive: number; leave: number }

/** An element's top in document px. */
const top = (el: Element) => el.getBoundingClientRect().top + window.scrollY

export function measureStops(): Stop[] {
  const max = document.documentElement.scrollHeight - window.innerHeight
  const vh = window.innerHeight
  const tops = LAYERS.map((layer) => {
    const el = document.getElementById(layer.section)
    return el ? top(el) : max + vh * ARRIVE_AT
  })
  const pinned = [...document.querySelectorAll('[data-chapter]')]
    .map((el) => ({ start: top(el), end: top(el) + el.getBoundingClientRect().height - vh }))
    .filter((c) => c.end - c.start >= vh * 0.2)

  const stops: Stop[] = []
  let previous = 0
  LAYERS.forEach((_, i) => {
    const arrive = i === 0 ? 0 : Math.min(max, Math.max(previous, tops[i] - vh * ARRIVE_AT))
    // Hold through the pinned chapters between this layer's content and the next layer's.
    const next = i + 1 < tops.length ? tops[i + 1] : Infinity
    let leave = arrive
    for (const c of pinned) {
      if (i > 0 && c.start >= tops[i] - 1 && c.start < next) leave = Math.max(leave, c.end)
    }
    const nextArrive = i + 1 < tops.length ? tops[i + 1] - vh * ARRIVE_AT : max
    leave = Math.min(max, Math.max(arrive, Math.min(leave, nextArrive)))
    stops.push({ arrive, leave })
    previous = leave
  })
  return stops
}

/** Document scroll in px → journey 0..1. */
export function toJourney(scroll: number, stops: Stop[]): number {
  const last = stops.length - 1
  for (let i = 0; i <= last; i++) {
    const { arrive, leave } = stops[i]
    if (scroll < arrive) {
      if (i === 0) return 0
      const from = stops[i - 1].leave
      // Two layers on the same stop (the page ran out first): jump, don't divide by zero.
      const local = arrive > from ? (scroll - from) / (arrive - from) : 1
      return (i - 1 + local) / last
    }
    if (scroll <= leave) return i / last
  }
  return 1
}
