import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import { filterServerMatchInputs } from './src/lib/recoveryWorkflow.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface CandidateItemInput {
  id: string;
  itemName: string;
  category: string;
  color: string;
  brand?: string;
  description: string;
  location: string;
  keptLocation?: string;
  status?: string;
  active?: boolean;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // Serve uploaded item images cleanly
  app.get('/api/uploads/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    if (!/^[a-zA-Z0-9_.\-]+$/.test(safeName)) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }
    const targetPath = path.join(UPLOADS_DIR, safeName);
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }
    res.sendFile(targetPath);
  });

  // Upload item image (max 5 MB, image MIME types only)
  app.post('/api/uploads', (req, res) => {
    try {
      const { mimeType, base64Data } = req.body as {
        mimeType?: string;
        base64Data?: string;
      };

      if (!mimeType || !mimeType.startsWith('image/')) {
        res.status(400).json({ error: 'Only image MIME types are allowed.' });
        return;
      }

      if (!base64Data || typeof base64Data !== 'string') {
        res.status(400).json({ error: 'Missing image payload.' });
        return;
      }

      const cleanedBase64 = base64Data.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const buffer = Buffer.from(cleanedBase64, 'base64');

      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        res.status(400).json({ error: 'Image must be between 1 byte and 5 MB.' });
        return;
      }

      const extMap: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
      };
      const ext = extMap[mimeType.toLowerCase()] || 'jpg';
      const fileName = `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const targetPath = path.join(UPLOADS_DIR, fileName);

      fs.writeFileSync(targetPath, buffer);
      res.json({ url: `/api/uploads/${fileName}` });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to store uploaded image.',
      });
    }
  });

  // Server-side Gemini AI item matching
  app.post('/api/ai/match', async (req, res) => {
    try {
      const { lostItem, foundItems } = req.body as {
        lostItem?: CandidateItemInput;
        foundItems?: CandidateItemInput[];
      };

      if (!lostItem || !Array.isArray(foundItems)) {
        res.status(400).json({ error: 'lostItem and foundItems array are required.' });
        return;
      }

      const activeCandidates = filterServerMatchInputs(lostItem, foundItems);

      if (activeCandidates.length === 0) {
        res.json({ matches: [] });
        return;
      }

      const ai = getGeminiClient();

      const prompt = `You are a campus Lost & Found Detective verification analyst.
Compare the following LOST ITEM against the candidate FOUND ITEMS.

LOST ITEM:
- Name: ${lostItem.itemName}
- Category: ${lostItem.category}
- Color: ${lostItem.color}
- Brand: ${lostItem.brand || 'Unspecified'}
- Location Last Seen: ${lostItem.location}
- Description: ${lostItem.description}

CANDIDATE FOUND ITEMS:
${activeCandidates
  .slice(0, 25)
  .map(
    (f, idx) =>
      `${idx + 1}. ID: ${f.id} | Name: ${f.itemName} | Category: ${f.category} | Color: ${f.color} | Brand: ${f.brand || 'Unspecified'} | Found At: ${f.location} | Kept At: ${f.keptLocation || 'Campus Desk'} | Description: ${f.description}`
  )
  .join('\n')}

Return ONLY plausible matches (score >= 45 on a 0-100 scale), ordered highest score first (max 5 matches).
For each match:
- foundId: exact ID from the candidate list
- score: integer 45-100 representing match confidence
- reason: concise 1-2 sentence explanation comparing attributes and location
- distinguishingQuestions: 2 to 3 specific ownership verification questions the finder can use to verify the claimant truly owns the item (ask about markings, contents, wallpaper, case details, or serial hints without giving away the answer).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    foundId: { type: Type.STRING },
                    score: { type: Type.INTEGER },
                    reason: { type: Type.STRING },
                    distinguishingQuestions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['foundId', 'score', 'reason', 'distinguishingQuestions'],
                },
              },
            },
            required: ['matches'],
          },
        },
      });

      const rawText = (response.text ?? '{"matches":[]}').trim();
      const parsed = JSON.parse(rawText) as {
        matches?: Array<{
          foundId: string;
          score: number;
          reason: string;
          distinguishingQuestions: string[];
        }>;
      };

      res.json({ matches: Array.isArray(parsed.matches) ? parsed.matches : [] });
    } catch (error) {
      console.error('Gemini match error:', error);
      const message =
        error instanceof Error ? error.message : 'AI matching request failed.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lost & Found Detective server running on port ${PORT}`);
  });
}

void startServer();
