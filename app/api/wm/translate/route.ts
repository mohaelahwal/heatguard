/* English PAGA announcement → Hindi + Arabic (session-gated by middleware like all /api/wm routes). */
import { openai } from '@ai-sdk/openai'
import { generateText } from 'ai'

export const maxDuration = 30

export async function POST(req: Request) {
  if (!process.env.OPENAI_API_KEY) return Response.json({ error: 'OPENAI_API_KEY is not set' }, { status: 500 })
  const { text } = (await req.json()) as { text?: string }
  const en = String(text ?? '').trim().slice(0, 1200)
  if (!en) return Response.json({ error: 'Nothing to translate' }, { status: 400 })

  try {
    const { text: out } = await generateText({
      model: openai('gpt-4o-mini'),
      temperature: 0.2,
      system: 'You translate industrial-plant public-address safety announcements. Keep them short, clear and imperative, suitable to be read aloud. Keep station/route codes (e.g. MP-03, MAR, WP-01) unchanged. Write numbers as words. Reply ONLY with JSON: {"hi": "<Hindi in Devanagari>", "ar": "<Modern Standard Arabic>"}',
      prompt: en,
    })
    const json = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) as { hi?: string; ar?: string }
    return Response.json({ hi: json.hi ?? '', ar: json.ar ?? '' })
  } catch (e) {
    console.error('WM translate failed:', e)
    return Response.json({ error: 'Translation failed' }, { status: 502 })
  }
}
