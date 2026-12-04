/* Speech → text for voice commands (OpenAI transcription API). */
export const maxDuration = 30

const MAX_BYTES = 8 * 1024 * 1024

export async function POST(req: Request) {
  const key = process.env.OPENAI_API_KEY
  if (!key) return Response.json({ error: 'OPENAI_API_KEY is not set' }, { status: 500 })

  const form = await req.formData()
  const audio = form.get('audio')
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: 'No audio received' }, { status: 400 })
  if (audio.size > MAX_BYTES) return Response.json({ error: 'Recording too long' }, { status: 413 })

  const prompt = 'HeatGuard weather monitoring. Terms: TWL, WBGT, PAGA, H2S, muster point, well pad, MAWS, visibility, convoy, shamal, Al Dhafra.'

  for (const model of ['gpt-4o-mini-transcribe', 'whisper-1']) {
    const body = new FormData()
    body.append('file', audio, 'speech.webm')
    body.append('model', model)
    body.append('prompt', prompt)
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body,
    })
    if (res.ok) {
      const data = (await res.json()) as { text?: string }
      return Response.json({ text: (data.text ?? '').trim() })
    }
    const err = await res.text()
    console.error(`WM transcribe (${model}) failed:`, res.status, err.slice(0, 300))
    if (res.status === 401 || /billing|quota/i.test(err)) {
      return Response.json({ error: 'Voice unavailable: OpenAI key or billing problem.' }, { status: 502 })
    }
  }
  return Response.json({ error: 'Could not transcribe audio' }, { status: 502 })
}
