import Anthropic from '@anthropic-ai/sdk'
import{ Router } from 'express'
import { fetch as undiciFetch } from 'undici'
import { ROAST_PROMPT, buildRoastInput, parseRoastResponse } from './roastPrompt.js'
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
    const response = await anthropic.messages.create({
        model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
        max_tokens: 1000,
        system: ROAST_PROMPT,
        messages: [
            { role: 'user', content: buildRoastInput(resumeText) },
        ],
    })
    const result = parseRoastResponse(response)

    if (!result) {
        return res.status(500) .json({ error: 'Unexpected response shaped from AI'
        })
    }

    return res.json(result)
} catch (err) {
    console.error(err)
    return res.status(500) .json({ error: 'Something went wrong while generating your roast. Please try again later.' })
}
})

export default router
        