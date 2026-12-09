/** 🎙 Овоз дар сайт: сабти браузер → матн (Groq Whisper) → хароҷот/даромад */
import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { asyncHandler, parse } from '../lib/http.js';
import { HttpError } from '../lib/errors.js';
import { config } from '../config.js';
import { transcribe, voiceEnabled, voiceToEntry } from '../services/telegram/voice.js';

const router = Router();
router.get('/', (_req, res) => res.json({ enabled: voiceEnabled() }));

const limiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: config.env === 'test' ? 10_000 : 120,
  keyGenerator: (req) => req.userId ?? 'anon',
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Сабтҳо зиёд. Баъдтар кӯшиш кунед' } },
});

router.post(
  '/',
  limiter,
  asyncHandler(async (req, res) => {
    if (!voiceEnabled()) throw new HttpError(503, 'VOICE_DISABLED', 'Овоз ҳоло фаъол нест (GROQ_API_KEY)');
    const { data, mime } = parse(z.object({ data: z.string().min(100).max(4_000_000), mime: z.string().max(60).default('audio/webm') }), req.body);
    const b64 = data.includes(',') ? data.slice(data.indexOf(',') + 1) : data;
    const audio = Buffer.from(b64, 'base64');
    if (audio.length < 200 || audio.length > 3_000_000) throw new HttpError(400, 'BAD_AUDIO', 'Сабт хеле кӯтоҳ ё дароз аст');
    const ext = mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac') ? 'm4a' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : 'webm';
    let text: string;
    try {
      text = (await transcribe(audio, `voice.${ext}`)).trim();
    } catch (e) {
      console.error('[voice web]', e);
      throw new HttpError(502, 'VOICE_FAILED', 'Овоз фаҳмида нашуд. Боз кӯшиш кунед');
    }
    res.json({ text, entry: voiceToEntry(text) });
  }),
);

export default router;
