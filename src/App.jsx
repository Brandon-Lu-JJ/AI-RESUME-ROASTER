import { useState } from 'react'

const MIN_RESUME_LENGTH = 200
const MAX_PDF_BYTES = 4 * 1024 * 1024
const RAILWAY_ORIGIN = 'https://ai-resume-roaster-production-8afe6270.up.railway.app'

async function postApi(path, requestOptions) {
  // Send requests from Vercel directly to Railway so rate limits apply per visitor.
  const useDirectApi =
    import.meta.env.PROD && window.location.hostname.endsWith('.vercel.app')

  if (useDirectApi) {
    try {
      return await fetch(`${RAILWAY_ORIGIN}${path}`, requestOptions)
    } catch {
      // Keep the same-origin proxy available while a backend deployment is rolling out.
      return await fetch(path, requestOptions)
    }
  }

  return fetch(path, requestOptions)
}

export default function App() {
  const [resumeText, setResumeText] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [uploadedFile, setUploadedFile] = useState('')
  const [uploadError, setUploadError] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [showValidation, setShowValidation] = useState(false)
  const [resultKey, setResultKey] = useState(0)

  const trimmedLength = resumeText.trim().length
  const isValid = trimmedLength >= MIN_RESUME_LENGTH
  const remaining = Math.max(MIN_RESUME_LENGTH - trimmedLength, 0)
  const isBusy = isLoading || isUploading

  async function handleUpload(files) {
    if (isBusy || !files?.length) {
      return
    }

    setUploadError('')
    if (files.length > 1) {
      setUploadError('Please upload one PDF at a time.')
      return
    }

    const file = files[0]
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setUploadError('Please upload a PDF file.')
      return
    }
    if (file.size > MAX_PDF_BYTES) {
      setUploadError('PDF files must be 4 MB or smaller.')
      return
    }
    if (file.size === 0) {
      setUploadError('This file is empty. Please choose another PDF.')
      return
    }

    setIsUploading(true)
    try {
      const response = await postApi('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/pdf' },
        body: file,
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data.error || 'Could not upload this PDF. Please try again.')
      }
      if (typeof data.resumeText !== 'string' || !data.resumeText.trim()) {
        throw new Error('No readable text was found in this PDF.')
      }

      setResumeText(data.resumeText)
      setUploadedFile(file.name)
      setShowValidation(data.resumeText.trim().length < MIN_RESUME_LENGTH)
      setResult(null)
      setError('')
    } catch (err) {
      setUploadError(err.message || 'Could not upload this PDF. Please try again.')
    } finally {
      setIsUploading(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setShowValidation(true)

    if (!isValid || isBusy) {
      return
    }

    setIsLoading(true)
    setError('')
    setResult(null)

    try {
      const response = await postApi('/api/roast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resumeText: resumeText.trim() }),
      })

      let data = null
      try {
        data = JSON.parse(await response.text())
      } catch {
        // Handled below without rendering an unreadable response.
      }

      if (!response.ok) {
        throw new Error(
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : 'Could not roast this resume. Please try again.',
        )
      }

      if (typeof data?.roast !== 'string' || !data.roast.trim()) {
        setResult({
          roast: 'We could not read the review returned by the server. Your resume is still here, so you can try again.',
          suggestions: [],
          score: null,
          fallback: true,
          resumeText: resumeText.trim(),
        })
      } else {
        const suggestions = Array.isArray(data.suggestions)
          ? data.suggestions.filter((item) => typeof item === 'string' && item.trim())
          : []
        const hasValidScore =
          Number.isInteger(data.score) && data.score >= 0 && data.score <= 100

        setResult({
          roast: data.roast,
          suggestions,
          score: hasValidScore ? data.score : null,
          fallback: Boolean(
            data.fallback ||
            (data.suggestions !== undefined && suggestions.length !== 3) ||
            (data.score != null && !hasValidScore),
          ),
          resumeText: resumeText.trim(),
        })
      }
      setResultKey((key) => key + 1)
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,_rgba(255,90,54,0.18),_transparent_62%)]" />

      <main className="relative mx-auto flex min-h-screen w-full max-w-2xl flex-col px-5 py-14 sm:px-8 sm:py-20">
        <header className="mb-10 text-center">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/80 px-3 py-1 text-xs font-semibold tracking-wide text-orange-600 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
            Brutally honest. Weirdly helpful.
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-zinc-950 sm:text-5xl">
            AI Resume Roaster
          </h1>
          <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-zinc-600">
            Upload or paste your resume. Get a sharp roast, then three fixes you can actually use.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-7">
          <div
            onDragOver={(event) => {
              event.preventDefault()
              if (!isBusy) setIsDragging(true)
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setIsDragging(false)
              }
            }}
            onDrop={(event) => {
              event.preventDefault()
              setIsDragging(false)
              handleUpload(event.dataTransfer.files)
            }}
            className={`rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${
              isDragging ? 'border-orange-500 bg-orange-50' : 'border-orange-200 bg-orange-50/40'
            }`}
            aria-busy={isUploading}
          >
            <svg
              className="mx-auto mb-3 h-7 w-7 text-orange-500"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 16V4m0 0L7 9m5-5 5 5" />
              <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
            </svg>
            <label
              htmlFor="resume-upload"
              className={`inline-flex items-center gap-2 rounded-xl bg-orange-100 px-4 py-2 text-sm font-semibold text-orange-700 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-orange-200 ${
                isBusy ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-orange-200'
              }`}
            >
              {isUploading && (
                <span
                  className="h-4 w-4 animate-spin rounded-full border-2 border-orange-300 border-t-orange-700"
                  aria-hidden="true"
                />
              )}
              {isUploading ? 'Reading your PDF...' : 'Upload PDF resume'}
              <input
                id="resume-upload"
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                disabled={isBusy}
                aria-describedby="upload-help"
                onChange={(event) => {
                  const files = Array.from(event.target.files || [])
                  event.target.value = ''
                  handleUpload(files)
                }}
              />
            </label>
            <p id="upload-help" className="mt-2 text-xs text-zinc-500">
              or drag and drop a PDF here · up to 4 MB
            </p>
            <div role="status" aria-live="polite">
              {uploadedFile && !isUploading && (
                <p className="mt-3 text-sm text-zinc-700 [overflow-wrap:anywhere]">
                  Loaded <span className="font-medium">{uploadedFile}</span>. Review or edit the text below.
                </p>
              )}
            </div>
          </div>

          {uploadError && (
            <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              {uploadError}
            </p>
          )}

          <div className="my-5 flex items-center gap-3 text-xs text-zinc-500" aria-hidden="true">
            <span className="h-px flex-1 bg-zinc-200" />
            or paste your resume
            <span className="h-px flex-1 bg-zinc-200" />
          </div>

          <label htmlFor="resume-input" className="mb-2 block text-sm font-medium text-zinc-800">
            Your resume
          </label>
          <textarea
            id="resume-input"
            value={resumeText}
            onChange={(event) => {
              setResumeText(event.target.value)
              if (showValidation) {
                setShowValidation(event.target.value.trim().length < MIN_RESUME_LENGTH)
              }
            }}
            disabled={isBusy}
            rows={12}
            placeholder="Paste at least 200 characters of your resume here..."
            className="w-full resize-y rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm leading-relaxed text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100 disabled:cursor-not-allowed disabled:opacity-70"
            aria-invalid={showValidation && !isValid}
            aria-describedby="resume-help"
          />

          <div id="resume-help" className="mt-3 flex items-start justify-between gap-4 text-sm">
            <p className={showValidation && !isValid ? 'text-orange-600' : 'text-zinc-500'}>
              {showValidation && !isValid
                ? `Add ${remaining} more character${remaining === 1 ? '' : 's'} to unlock the roast.`
                : 'Minimum 200 characters.'}
            </p>
            <p className={isValid ? 'font-medium text-emerald-600' : 'tabular-nums text-zinc-500'}>
              {trimmedLength} / {MIN_RESUME_LENGTH}
            </p>
          </div>

          <button
            type="submit"
            disabled={isBusy}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-200 disabled:cursor-not-allowed disabled:bg-orange-300"
          >
            {isLoading ? (
              <>
                <span
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                  aria-hidden="true"
                />
                Roasting your resume...
              </>
            ) : (
              'Roast my resume'
            )}
          </button>
        </form>

        {isLoading && (
          <p className="mt-6 text-center text-sm text-zinc-500" role="status" aria-live="polite">
            Reading every bullet. Sharpening the jokes.
          </p>
        )}

        {error && (
          <div
            className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            {error}
          </div>
        )}

        {result && (
          <section
            key={resultKey}
            className="animate-fade-in mt-8 rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:p-7"
            aria-live="polite"
          >
            <div className="mb-4 flex items-center justify-between gap-4">
              <span className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-700">
                Your roast
              </span>
              {result.score !== null && (
                <p className="text-sm text-zinc-600">
                  Resume score{' '}
                  <span className="ml-1 text-2xl font-semibold tracking-tight text-zinc-950">
                    {result.score}
                  </span>
                  <span className="text-zinc-500">/100</span>
                </p>
              )}
            </div>
            {result.fallback && (
              <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800">
                This review is incomplete because the AI response was unexpected. You can submit your resume again for a full review.
              </p>
            )}
            <p className="whitespace-pre-wrap break-words text-sm leading-7 text-zinc-700">{result.roast}</p>

            {result.suggestions.length > 0 && (
              <div className="mt-6 border-t border-zinc-100 pt-6">
                <h2 className="mb-4 text-base font-semibold text-zinc-950">Ways to improve</h2>
                <ol className="space-y-3">
                  {result.suggestions.map((suggestion, index) => (
                    <li key={index} className="flex items-start gap-3 text-sm leading-6 text-zinc-700">
                      <span
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-semibold text-orange-700"
                        aria-hidden="true"
                      >
                        {index + 1}
                      </span>
                      <span className="min-w-0 break-words">{suggestion}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <details className="mt-6 border-t border-zinc-100 pt-5">
              <summary className="cursor-pointer text-sm font-medium text-zinc-700">
                Original resume
              </summary>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-zinc-600">
                {result.resumeText}
              </p>
            </details>
          </section>
        )}
      </main>
    </div>
  )
}
