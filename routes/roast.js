import Anthropic from '@anthropic-ai/sdk'
import{ Router } from 'express'
import { fetch as undiciFetch } from 'undici'
const router = Router ()
const httpFetch =
    typeof globalThis.fetch === 'function'
     ? globalThis.fetch.bind(globalThis)
     : undiciFetch

const DEFAULT_MODEL = 'claude-sonnet-4-6'
const MIN_RESUME_LENGTH = 200

router.post('/api/roast', async (req, res) => {
    const resumeText = req.body?.resumeText

   if (typeof resumeText !== 'string' || resumeText.trim().length < MIN_RESUME_LENGTH) {
    return res.status(400) .json({
        error: 'resumeText is required as a non-empty string with at least 200 characters.',
    })
}

const apiKey = process.env.ANTHROPIC_API_KEY
if (!apiKey) {
    console.error('ANTHROPIC_API_KEY is not set in the environment variables.')
    return res.status(500) .json({
        error: 'Server is not configured with an Anthropic API key.',
    })
}

try {
    const anthropic = new Anthropic({ apiKey, fetch: httpFetch })
    const userContent = 'You are a witty, brutally honest resume reviewer. Read this resume and provide a short roast that is funny, but also genuinely useful and actionable for the candidate. End with three concrete suggestions for improvement. Then append the resume text again, so the candidate can see the suggestions and improve their resume.'
    const response = await anthropic.messages.create({
        model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
        max_tokens: 1000,
        messages: [
            { role: 'system', content: userContent },
            { role: 'user', content: resumeText },
        ],
    })
    const firstBlock = response.content[0]
    const roast = firstBlock.type === 'text' ? firstBlock.text : ''

    if (!roast) {
        return res.status(500) .json({ error: 'Unexpected response shaped from AI'
        })
    }

    return res.json({ roast })
} catch (err) {
    console.error(err)
    return res.status(500) .json({ error: 'Something went wrong while generating your roast. Please try again later.' })
}
})

export default router
        