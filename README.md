# AI Resume Roaster

AI Resume Roaster is a web app that uses Anthropic's Claude to review resumes with witty, honest feedback. Users can paste their resume or upload a PDF. The app returns a short roast, a quality score from 0 to 100, and three actionable suggestions.

The frontend is built with React 19, Vite, and Tailwind CSS. In production, an Express server hosts the built frontend and provides the API. During development, a Vite plugin serves the same API endpoints, so a single command runs the whole app.

[Live app on Vercel](https://ai-resume-roaster-eosin.vercel.app) · [Live app on Railway](https://ai-resume-roaster-production-8afe6270.up.railway.app)

## Features

- **PDF uploads:** Select or drag and drop a text-based PDF of up to 4 MB and 20 pages. The server extracts up to 50,000 characters with `pdf-parse`, and the extracted text can be edited before submitting. Scanned, image-only PDFs are not supported because the app does not perform OCR.
- **Structured feedback:** Resumes must contain at least 200 characters. Claude is instructed to return JSON containing a roast, three suggestions, and a score.
- **Graceful fallback:** If Claude returns malformed or incomplete output, the server keeps any valid feedback and fills in general suggestions. It leaves out the score when no valid score is available.
- **Rate limiting:** The production server allows each IP address 5 roast requests and 10 PDF uploads per minute. These limits are stored in memory and reset when the server restarts.
- **Server-side API key:** The Anthropic API key stays on the server and is never sent to the browser.

Uploaded PDFs are processed in memory and are not saved by the app. The resume text is sent to Anthropic to generate the review.

## Getting started

### Requirements

- Node.js 22.19.0 or later
- npm
- An Anthropic API key from the [Anthropic Console](https://console.anthropic.com/)

### Installation

```bash
git clone https://github.com/Brandon-Lu-JJ/AI-RESUME-ROASTER.git
cd AI-RESUME-ROASTER
npm install
cp .env.example .env
```

Open `.env` and replace `your_key_here` with your Anthropic API key. Write values without quotation marks, because the production server reads them literally.

```dotenv
ANTHROPIC_API_KEY=your_key_here
# ANTHROPIC_MODEL=claude-sonnet-4-6
# PORT=3001
```

`.env` is ignored by Git. Keep your actual key out of commits.

### Run locally

```bash
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. Restart the development server after changing environment variables.

To run the production server locally:

```bash
npm run build
npm start
```

Then open `http://localhost:3001`, or the port set by `PORT`.

### Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Vite development server with local API endpoints. |
| `npm run build` | Builds the frontend into `dist/`. |
| `npm start` | Starts the Express server, which serves the API and the built frontend. |
| `npm run lint` | Checks the code with Oxlint. |
| `npm run preview` | Previews the built frontend. Use `npm start` to preview the app with its API. |

## Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `ANTHROPIC_API_KEY` | Yes | None | Authenticates server requests to the Anthropic API. |
| `ANTHROPIC_MODEL` | No | `claude-sonnet-4-6` | Overrides the Claude model used to review resumes. |
| `PORT` | No | `3001` | Port for the production Express server. Railway sets this automatically. Vite uses its own port during development. |
| `RAILWAY_ENVIRONMENT_ID`, `RAILWAY_PROJECT_ID`, `RAILWAY_ENVIRONMENT` | No | Unset | Provided automatically by Railway. When any of these is present, the server uses Railway's `X-Real-IP` header to identify visitors for rate limiting. Otherwise, it uses the connecting socket's address. |

Do not prefix the API key with `VITE_`, because Vite exposes variables with that prefix to the browser.

## API

### `POST /api/roast`

Send JSON with the resume text:

```json
{
  "resumeText": "Your resume text, at least 200 characters..."
}
```

A successful response has this structure:

```json
{
  "roast": "Your resume lists teamwork as a skill, but every bullet begins and ends with you.",
  "suggestions": [
    "Describe a specific project and your role in it.",
    "Add a measurable result to each recent role.",
    "Start each bullet with a strong action verb."
  ],
  "score": 48
}
```

When fallback feedback is used, the response also includes `"fallback": true`, and `score` may be `null`.

### `POST /api/upload`

Send the raw PDF file as the request body with the header `Content-Type: application/pdf`.

```bash
curl -X POST http://localhost:5173/api/upload \
  -H "Content-Type: application/pdf" \
  --data-binary @resume.pdf
```

A successful response contains the extracted text:

```json
{
  "resumeText": "Text extracted from the PDF..."
}
```

Errors from either endpoint are returned as JSON with an `error` message. The production server returns HTTP 429 when a rate limit is exceeded.

## Project structure

```text
.
├── src/
│   ├── App.jsx          # Upload, text input, and results interface
│   ├── main.jsx         # React entry point
│   └── index.css        # Tailwind CSS and animations
├── routes/
│   ├── roast.js         # Production roast endpoint
│   ├── roastPrompt.js   # Shared Claude prompt and response parser
│   └── upload.js        # Shared PDF upload and text extraction
├── server.js            # Production Express server, CORS, and rate limiting
├── vite.config.js       # Vite configuration and development API
├── railway.json         # Railway build and start settings
├── vercel.json          # Vercel rewrites to the Railway API
└── .env.example         # Template for local environment variables
```

## Deployment

### Railway

Railway can host the entire app as a single service.

1. Create a Railway service from this GitHub repository.
2. Add `ANTHROPIC_API_KEY` to the service's environment variables.
3. Set the build command to `npm run build` and the start command to `npm start`, matching `railway.json`.
4. Deploy the service and generate a public domain.

### Vercel with Railway

Vercel hosts the static frontend, while Railway runs the API. To use your own Railway service:

1. Replace both Railway URLs in `vercel.json` with your service's corresponding endpoints.
2. Update `RAILWAY_ORIGIN` in `src/App.jsx` to your Railway domain.
3. Deploy the repository to Vercel with the Vite preset, build command `npm run build`, and output directory `dist`.

The frontend on `*.vercel.app` sends API requests directly to Railway so that rate limits apply to each visitor. If that connection fails, it retries through the same-origin Vercel rewrite. The Anthropic API key is only needed on Railway.
