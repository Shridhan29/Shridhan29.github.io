import { MathUtils, type PerspectiveCamera, Vector3 } from 'three'

/**
 * Places 3D content inside a DOM element's on-screen box.
 *
 * Some layers are illustrations inside an article rather than scenery around
 * it. The page reserves an empty element — a stage — and the layer draws into
 * it: on the camera ray through the stage's centre, at a fixed distance, sized
 * to the stage's height. Recomputed every frame, so the content stays locked to
 * the stage while the page scrolls and the camera moves.
 */

const point = new Vector3()
const forward = new Vector3()

export type StageFit = {
  /** False when the stage is not laid out (hidden at this breakpoint) or off screen. */
  visible: boolean
  /** World-space height that fills the stage. */
  height: number
  /** World-space width that fills the stage. */
  width: number
  /** Stage centre's vertical position on screen, -1 at the bottom and 1 at the top. */
  screenY: number
  /**
   * How far the visitor has read through the stage, -1 arriving to 1 leaving.
   * Inside a pinned chapter (`[data-chapter]` taller than the viewport) the
   * stage holds still, so this follows the scroll through the chapter instead;
   * elsewhere it equals `screenY`.
   */
  travel: number
}

const chapters = new WeakMap<Element, Element | null>()

/** Progress through the stage's pinned chapter, -1 to 1, or null when it is not pinned. */
function chapterTravel(stage: Element, viewportHeight: number): number | null {
  let chapter = chapters.get(stage)
  if (chapter === undefined) {
    chapter = stage.closest('[data-chapter]')
    chapters.set(stage, chapter)
  }
  if (!chapter) return null
  const rect = chapter.getBoundingClientRect()
  const run = rect.height - viewportHeight
  // Not pinned at this breakpoint: the chapter is no taller than the screen.
  if (run < viewportHeight * 0.2) return null
  return MathUtils.clamp(-rect.top / run, 0, 1) * 2 - 1
}

export function fitToStage(
  stage: Element,
  camera: PerspectiveCamera,
  viewport: { width: number; height: number },
  distance: number,
  out: Vector3,
): StageFit {
  const rect = stage.getBoundingClientRect()
  if (rect.width === 0 || rect.bottom < 0 || rect.top > viewport.height) {
    return { visible: false, height: 0, width: 0, screenY: 0, travel: 0 }
  }

  // The rig moved the camera this frame; its matrices are refreshed at render,
  // which is too late for unprojecting now — reading them stale makes the
  // content lag one frame behind the page while scrolling.
  camera.updateMatrixWorld()

  const screenX = ((rect.left + rect.width / 2) / viewport.width) * 2 - 1
  const screenY = -((rect.top + rect.height / 2) / viewport.height) * 2 + 1
  point.set(screenX, screenY, 0.5).unproject(camera).sub(camera.position).normalize()
  out.copy(camera.position).addScaledVector(point, distance)

  // Size by depth along the view axis, not along the ray, or content off-centre
  // would shrink.
  camera.getWorldDirection(forward)
  const depth = distance * point.dot(forward)
  const viewHeight = 2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * depth
  const worldPerPx = viewHeight / viewport.height
  return {
    visible: true,
    height: rect.height * worldPerPx,
    width: rect.width * worldPerPx,
    screenY,
    travel: chapterTravel(stage, viewport.height) ?? MathUtils.clamp(screenY, -1, 1),
  }
}
