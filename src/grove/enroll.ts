export type Resident = {
  id: string
  name: string
  character: string
  face: string
  angle?: number
  lat?: number
}
const db = new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open('little-grove', 1)
  r.onupgradeneeded = () =>
    r.result.createObjectStore('residents', { keyPath: 'id' })
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})
export async function residents(): Promise<Resident[]> {
  const database = await db
  return new Promise((resolve, reject) => {
    const r = database
      .transaction('residents')
      .objectStore('residents')
      .getAll()
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function write(change: (store: IDBObjectStore) => void) {
  const tx = (await db).transaction('residents', 'readwrite')
  change(tx.objectStore('residents'))
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
export function save(person: Resident) {
  return write((store) => {
    store.put(person)
  })
}
export function removeResident(id: string) {
  return write((store) => {
    store.delete(id)
  })
}

export function setupEnrollment(join: (person: Resident) => Promise<void>) {
  const dialog = document.querySelector('dialog')!
  const form = dialog.querySelector('form')!
  const video = dialog.querySelector('video')!
  const input = form.querySelector<HTMLInputElement>('[type=file]')!
  const portrait = form.querySelector<HTMLImageElement>('.portrait')!
  const editor = form.querySelector<HTMLElement>('.texture-editor')!
  const sample = editor.querySelector('canvas')!
  const brush = editor.querySelector<HTMLInputElement>('[type=color]')!
  const texture = sample.getContext('2d')!
  const original = document.createElement('canvas')
  let stroke: { id: number; x: number; y: number } | null = null
  function paint(event: PointerEvent) {
    if (!stroke || stroke.id !== event.pointerId) return
    const rect = sample.getBoundingClientRect()
    const x = ((event.clientX - rect.left) * sample.width) / rect.width
    const y = ((event.clientY - rect.top) * sample.height) / rect.height
    texture.strokeStyle = texture.fillStyle = brush.value
    texture.lineWidth = 16
    texture.lineCap = 'round'
    texture.beginPath()
    texture.moveTo(stroke.x, stroke.y)
    texture.lineTo(x, y)
    texture.stroke()
    texture.beginPath()
    texture.arc(x, y, 8, 0, Math.PI * 2)
    texture.fill()
    stroke = { id: event.pointerId, x, y }
  }
  sample.onpointerdown = (e) => {
    if (e.button !== 0 || stroke) return
    const rect = sample.getBoundingClientRect()
    stroke = {
      id: e.pointerId,
      x: ((e.clientX - rect.left) * sample.width) / rect.width,
      y: ((e.clientY - rect.top) * sample.height) / rect.height,
    }
    sample.setPointerCapture(e.pointerId)
    paint(e)
  }
  sample.onpointermove = paint
  sample.onlostpointercapture = () => {
    stroke = null
  }
  editor.querySelector<HTMLButtonElement>('button')!.onclick = () => {
    texture.clearRect(0, 0, sample.width, sample.height)
    texture.drawImage(original, 0, 0)
  }

  const shutter = form.querySelector<HTMLButtonElement>('.shutter')!
  const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!
  const status = form.querySelector<HTMLElement>('[role=status]')!
  let stream: MediaStream | undefined,
    epoch = 0,
    revision = 0,
    character = '',
    face = ''
  function stop() {
    stream?.getTracks().forEach((t) => t.stop())
    stream = undefined
    video.srcObject = null
    video.hidden = true
  }
  function sync() {
    submit.disabled = !character || !face
  }
  dialog.onclose = () => {
    epoch++
    revision++
    stop()
    form.reset()
    character = face = ''
    portrait.hidden = editor.hidden = true
    portrait.removeAttribute('src')
    stroke = null
    shutter.disabled = false
    shutter.textContent = '카메라 켜고 촬영'
    status.textContent = ''
    sync()
  }
  dialog.querySelector<HTMLButtonElement>('.close')!.onclick = () =>
    dialog.close()
  window.addEventListener('pagehide', () => {
    epoch++
    stop()
  })
  input.onchange = async () => {
    const ticket = ++revision,
      file = input.files?.[0]
    character = ''
    editor.hidden = true
    sync()
    if (!file) return
    const url = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      if (ticket !== revision) return
      const c = document.createElement('canvas')
      const scale = 320 / Math.max(image.width, image.height)
      c.width = Math.max(1, Math.round(image.width * scale))
      c.height = Math.max(1, Math.round(image.height * scale))
      c.getContext('2d')!.drawImage(image, 0, 0, c.width, c.height)
      character = c.toDataURL()
      sample.width = original.width = c.width
      sample.height = original.height = c.height
      original.getContext('2d')!.drawImage(c, 0, 0)
      texture.drawImage(c, 0, 0)
      editor.hidden = false
      status.textContent = ''
    } catch {
      if (ticket === revision)
        status.textContent =
          '이미지를 읽지 못했어요. 다른 사진을 선택해 주세요.'
    } finally {
      URL.revokeObjectURL(url)
      sync()
    }
  }
  shutter.onclick = async () => {
    const ticket = ++epoch
    shutter.disabled = true
    face = ''
    portrait.hidden = true
    sync()
    try {
      status.textContent = '카메라 연결 중…'
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      })
      if (ticket !== epoch) {
        media.getTracks().forEach((t) => t.stop())
        return
      }
      stream = media
      video.srcObject = media
      video.hidden = false
      await video.play()
      for (let i = 5; i > 0; i--) {
        if (ticket !== epoch) return
        status.textContent = '얼굴을 중앙에 맞춰 주세요 · ' + i
        await new Promise((r) => setTimeout(r, 1000))
      }
      if (ticket !== epoch) return
      const c = document.createElement('canvas')
      c.width = c.height = 256
      const ctx = c.getContext('2d')!
      const side = Math.min(video.videoWidth, video.videoHeight) * 0.8
      ctx.translate(256, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(
        video,
        (video.videoWidth - side) / 2,
        (video.videoHeight - side) / 2,
        side,
        side,
        0,
        0,
        256,
        256,
      )
      face = c.toDataURL('image/jpeg', 0.9)
      portrait.src = face
      portrait.hidden = false
      shutter.textContent = '다시 촬영'
      status.textContent = '촬영했어요.'
    } catch {
      if (ticket === epoch)
        status.textContent =
          '카메라를 열 수 없어요. 브라우저의 카메라 권한과 연결을 확인해 주세요.'
    } finally {
      if (ticket === epoch) {
        stop()
        shutter.disabled = false
        sync()
      }
    }
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    const name = form
      .querySelector<HTMLInputElement>('[name=name]')!
      .value.trim()
    if (!name || !character || !face) return
    const person = {
      id: crypto.randomUUID(),
      name,
      character: sample.toDataURL(),
      face,
    }
    submit.disabled = true
    try {
      await join(person)
      dialog.close()
    } catch {
      status.textContent =
        '입주를 완료하지 못했어요. 저장 공간을 확인한 뒤 다시 시도해 주세요.'
      sync()
    }
  }
  return () => dialog.showModal()
}
