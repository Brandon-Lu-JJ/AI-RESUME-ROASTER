import { existsSync, readFileSync } from 'node:fs'
import { isIP } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import roastRouter from './routes/roast.js'
import { handlePdfUpload } from './routes/upload.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.join(__dirname, 'dist')

function loadLocalEnv() {
  const envPath = path.join(__dirname, '.env')
  if (!existsSync(envPath)) {
    return
  }

  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) {
      continue
    }

    const separator = trimmed.indexOf('=')
    if (separator === -1) {
      continue
    }

    const key = trimmed.slice(0, separator).trim()
    const value = trimmed.slice(separator + 1).trim()
    if (key && process.env[key] === undefined) {
      process.env[key] = value
    }
  }
}

loadLocalEnv()

const app = express()
const port = Number(process.env.PORT) || 3001

const isRailway = Boolean(
  process.env.RAILWAY_ENVIRONMENT_ID ||
  process.env.RAILWAY_PROJECT_ID ||
  process.env.RAILWAY_ENVIRONMENT,
)

function getClientKey(req) {
  // Railway's edge overwrites X-Real-IP with the address of the connecting client.
  const railwayIp = isRailway ? req.get('x-real-ip')?.trim() : undefined
  const ip = railwayIp && isIP(railwayIp)
    ? railwayIp
    : req.socket.remoteAddress

  return ip && isIP(ip) ? ipKeyGenerator(ip) : 'unknown'
}

const roastLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: getClientKey,
  message: {
    error: 'Too many roast requests. Please wait a minute and try again.',
  },
})

const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: getClientKey,
  message: {
    error: 'Too many PDF uploads. Please wait a minute and try again.',
  },
})

// Allow the Vercel frontend to call Railway directly, preserving each visitor's IP.
app.use(['/api/roast', '/api/upload'], (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Expose-Headers', 'Retry-After, RateLimit, RateLimit-Policy')

  if (req.method === 'OPTIONS') {
    res.sendStatus(204)
    return
  }

  next()
})

app.use('/api/roast', roastLimiter)
app.post('/api/upload', uploadLimiter, handlePdfUpload)
app.use(express.json({ limit: '1mb' }))
app.use(roastRouter)

if (existsSync(distDir)) {
  app.use(express.static(distDir))
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next()
      return
    }

    res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.listen(port, () => {
  console.log(`AI Resume Roaster listening on port ${port}`)
})
