import { PDFParse } from 'pdf-parse'

// Stay below Vercel's 4.5 MB request limit when the fallback proxy is used.
export const MAX_PDF_BYTES = 4 * 1024 * 1024
const MAX_PDF_PAGES = 20
const MAX_TEXT_LENGTH = 50000

function send(res, status, payload) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readPdf(req) {
  const chunks = []
  let size = 0
  let tooLarge = Number(req.headers['content-length']) > MAX_PDF_BYTES

  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_PDF_BYTES) {
      tooLarge = true
      chunks.length = 0
    }
    if (!tooLarge) {
      chunks.push(chunk)
    }
  }

  if (tooLarge) {
    const error = new Error('PDF files must be 4 MB or smaller.')
    error.status = 413
    throw error
  }

  return Buffer.concat(chunks)
}

export async function handlePdfUpload(req, res) {
  const contentType = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
  if (contentType !== 'application/pdf') {
    send(res, 415, { error: 'Please upload a PDF file.' })
    return
  }

  let buffer
  try {
    buffer = await readPdf(req)
  } catch (error) {
    if (!res.destroyed) {
      send(res, error.status || 400, {
        error: error.status === 413 ? error.message : 'Could not read the uploaded file. Please try again.',
      })
    }
    return
  }

  if (!buffer.subarray(0, 1024).includes(Buffer.from('%PDF-'))) {
    send(res, 400, { error: 'This file is not a valid PDF. Please choose another file.' })
    return
  }

  let parser
  try {
    parser = new PDFParse({ data: new Uint8Array(buffer) })
    const info = await parser.getInfo()
    if (info.total > MAX_PDF_PAGES) {
      send(res, 422, { error: 'Please upload a resume with 20 pages or fewer.' })
      return
    }

    const result = await parser.getText()
    const resumeText = result.pages
      .map((page) => page.text.trim())
      .filter(Boolean)
      .join('\n\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()

    if (!resumeText) {
      send(res, 422, {
        error: 'No readable text was found in this PDF. Scanned PDFs may contain only images. Please upload a text-based PDF or paste your resume.',
      })
      return
    }

    if (resumeText.length > MAX_TEXT_LENGTH) {
      send(res, 422, { error: 'This PDF contains too much text. Please upload a shorter resume.' })
      return
    }

    send(res, 200, { resumeText })
  } catch (error) {
    if (error?.name === 'PasswordException') {
      send(res, 422, { error: 'This PDF is password-protected. Please upload an unlocked PDF or paste your resume.' })
    } else {
      console.error('PDF extraction failed:', error?.message || error)
      send(res, 422, { error: 'Could not extract text from this PDF. Please try another file or paste your resume.' })
    }
  } finally {
    if (parser) {
      await parser.destroy().catch(() => {})
    }
  }
}
