'use client'

// 선생님이 고른 파일(폰 사진·그림 파일·PDF)을 올리기 좋은 쪽 사진(JPG)으로 바꾼다.
// 브라우저 안에서만 처리하므로 원본 파일은 서버로 가지 않는다.
//  - 너비는 최대 1600px로 줄인다 (손글씨 읽기에 충분, 한 장 0.3~0.8MB 정도)
//  - PDF는 쪽마다 한 장씩

export type PageImage = { id: string; blob: Blob; url: string; from: string }

const MAX_W = 1600
const MAX_H = 3200

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('사진으로 바꾸지 못했어요.'))), 'image/jpeg', 0.85))
}

function page(blob: Blob, from: string): PageImage {
  return { id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob), from }
}

async function fromImage(file: File): Promise<PageImage> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }) // 폰 사진 회전 정보 반영
  } catch {
    throw new Error(`'${file.name}' 그림을 열 수 없어요. JPG·PNG로 바꿔서 올려 주세요.`)
  }
  const s = Math.min(1, MAX_W / bmp.width, MAX_H / bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * s)
  canvas.height = Math.round(bmp.height * s)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // 투명한 PNG는 흰 바탕으로
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return page(await canvasToJpeg(canvas), file.name)
}

async function fromPdf(file: File): Promise<PageImage[]> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  let doc
  try {
    doc = await task.promise
  } catch {
    throw new Error(`'${file.name}' PDF를 열 수 없어요.`)
  }
  const out: PageImage[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i)
    const base = p.getViewport({ scale: 1 })
    const viewport = p.getViewport({ scale: Math.min(MAX_W / base.width, MAX_H / base.height) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    await p.render({ canvas, viewport, background: '#ffffff' }).promise
    out.push(page(await canvasToJpeg(canvas), `${file.name} ${i}쪽`))
    p.cleanup()
  }
  await task.destroy()
  return out
}

export async function filesToPages(files: File[]): Promise<PageImage[]> {
  const out: PageImage[] = []
  for (const f of files) {
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) out.push(...await fromPdf(f))
    else out.push(await fromImage(f))
  }
  return out
}
