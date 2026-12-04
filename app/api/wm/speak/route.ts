/* Text → speech for AI replies and PAGA previews (OpenAI speech API). */
export const maxDuration = 30

const VOICES = new Set(['alloy', 'verse', 'sage', 'coral', 'ash', 'nova', 'shimmer', 'echo'])

export async function POST(req: Request) {
  const key = process.env.OPENAI_API_KEY
  if (!key) return Response.json({ error: 'OPENAI_API_KEY is not set' }, { status: 500 })

  const { text, voice, style } = (await req.json()) as { text?: string; voice?: string; style?: 'assistant' | 'paga' }
  const input = String(text ?? '').replace(/[*_#`>]/g, '').trim().slice(0, 1500)
  if (!input) return Response.json({ error: 'Nothing to say' }, { status: 400 })
  const v = VOICES.has(String(voice)) ? String(voice) : 'alloy'

  const instructions = style === 'paga'
    ? 'Clear, calm public-address announcement in an industrial plant. Measured pace, authoritative.'
    : 'Calm, concise control-room assistant. Natural, friendly, efficient.'

  const attempts: Array<Record<string, string>> = [
    { model: 'gpt-4o-mini-tts', voice: v, input, instructions, response_format: 'mp3' },
    { model: 'tts-1', voice: ['verse', 'sage', 'coral', 'ash'].includes(v) ? 'alloy' : v, input, response_format: 'mp3' },
  ]
  for (const body of attempts) {
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok && res.body) {
      return new Response(res.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } })
    }
    const err = await res.text()
    console.error(`WM speak (${body.model}) failed:`, res.status, err.slice(0, 300))
    if (res.status === 401 || /billing|quota/i.test(err)) {
      return Response.json({ error: 'Voice unavailable: OpenAI key or billing problem.' }, { status: 502 })
    }
  }
  return Response.json({ error: 'Could not generate speech' }, { status: 502 })
}
