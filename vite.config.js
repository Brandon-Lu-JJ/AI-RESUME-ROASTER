import Anthropic from '@anthropic-ai/sdk'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

const MIN_RESUME_LENGTH = 200
const DEFAULT_MODEL = 'claude-sonnet-4-6'

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(payload))
}

function roastApiPlugin(env) {
  return {
    name: 'roast-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== '/api/roast' || req.method !== 'POST') {
          next()
          return
        }

        let body
        try {
          body = await readJsonBody(req)
        } catch {
          sendJson(res, 400, { error: 'Request body must be valid JSON.' })
          return
        }

        const resumeText = body?.resumeText
        if (typeof resumeText !== 'string' || resumeText.trim().length < MIN_RESUME_LENGTH) {
          sendJson(res, 400, {
            error: 'resumeText is required as a non-empty string with at least 200 characters.',
          })
          return
        }

        const apiKey = env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY
        if (!apiKey) {
          sendJson(res, 500, {
            error: 'Server is not configured with an Anthropic API key.',
          })
          return
        }

        try {
          const anthropic = new Anthropic({ apiKey })
          const response = await anthropic.messages.create({
            model: env.ANTHROPIC_MODEL || process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
            max_tokens: 1000,
            system:
              'You are a witty, brutally honest resume reviewer. Read this resume and provide a short roast that is funny, but also genuinely useful and actionable for the candidate. End with three concrete suggestions for improvement.',
            messages: [{ role: 'user', content: resumeText.trim() }],
          })

          const firstBlock = response.content[0]
          const roast = firstBlock?.type === 'text' ? firstBlock.text : ''

          if (!roast) {
            sendJson(res, 500, { error: 'Unexpected response shaped from AI' })
            return
          }

          sendJson(res, 200, { roast })
        } catch (error) {
          console.error(error)
          sendJson(res, 500, {
            error: 'Something went wrong while generating your roast. Please try again later.',
          })
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    devtools: {
      // Remove this `apply` property to enable devtools for build as well
      apply: 'serve',
    },
    plugins: [
      tailwindcss(),
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      roastApiPlugin(env),
    ],
  }
})
