import { useState } from 'react'

const MIN_RESUME_LENGTH = 200

export default function App() {
  const [resumeText, setResumeText] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const [showValidation, setShowValidation] = useState(false)
  const [resultKey, setResultKey] = useState(0)

  const trimmedLength = resumeText.trim().length
  const isValid = trimmedLength >= MIN_RESUME_LENGTH
  const remaining = Math.max(MIN_RESUME_LENGTH - trimmedLength, 0)

  async function handleSubmit(event) {
    event.preventDefault()
    setShowValidation(true)

    if (!isValid || isLoading) {
      return
    }

    setIsLoading(true)
    setError('')
    setResult('')

    try {
      const response = await fetch('/api/roast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resumeText: resumeText.trim() }),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data.error || 'Could not roast this resume. Please try again.')
      }

      if (!data.roast) {
        throw new Error('The roast came back empty. Please try again.')
      }

      setResult(data.roast)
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
            Paste your resume. Get a sharp roast, then three fixes you can actually use.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-7">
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
            disabled={isLoading}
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
            disabled={isLoading}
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
            <div className="mb-4 flex items-center gap-2">
              <span className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-700">
                Your roast
              </span>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-7 text-zinc-700">{result}</p>
          </section>
        )}
      </main>
    </div>
  )
}
