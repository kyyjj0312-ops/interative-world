import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

const oval = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
  400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21,
  54, 103, 67, 109,
]
const assetRoot = new URL(
  `${import.meta.env.BASE_URL}mediapipe/`,
  location.href,
).href
let detector

export function preparePortrait() {
  detector ??= FilesetResolver.forVisionTasks(assetRoot + 'wasm')
    .then((files) =>
      FaceLandmarker.createFromOptions(files, {
        baseOptions: {
          modelAssetPath: assetRoot + 'face_landmarker.task',
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        numFaces: 1,
      }),
    )
    .catch((error) => {
      detector = undefined
      throw error
    })
  return detector
}

export async function extractPortrait(frame) {
  const face = (await preparePortrait()).detect(frame).faceLandmarks[0]
  if (!face) return null
  const outline = oval.map((index) => ({ x: face[index].x, y: face[index].y }))
  const minX = Math.min(...outline.map(({ x }) => x))
  const maxX = Math.max(...outline.map(({ x }) => x))
  const minY = Math.min(...outline.map(({ y }) => y))
  const maxY = Math.max(...outline.map(({ y }) => y))
  if (minX < 0 || minY < 0 || maxX > 1 || maxY > 1) return null
  const pixelWidth = (maxX - minX) * frame.width
  const pixelHeight = (maxY - minY) * frame.height
  const photo = document.createElement('canvas')
  photo.height = 768
  photo.width = Math.max(1, Math.round((768 * pixelWidth) / pixelHeight))
  photo
    .getContext('2d')
    .drawImage(
      frame,
      minX * frame.width,
      minY * frame.height,
      pixelWidth,
      pixelHeight,
      0,
      0,
      photo.width,
      photo.height,
    )
  return {
    image: photo,
    outline: outline.map(({ x, y }) => ({
      x: (x - minX) / (maxX - minX),
      y: (y - minY) / (maxY - minY),
    })),
    nose: {
      x: (face[1].x - minX) / (maxX - minX),
      y: (face[1].y - minY) / (maxY - minY),
    },
  }
}
