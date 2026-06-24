import fs from 'fs';
import path from 'path';

export interface AIConfig {
  enabled: boolean;
  provider: 'ollama' | 'openai';
  endpoint: string; // e.g. http://localhost:11434 or http://localhost:1234
  model: string;    // e.g. llava, llama3-vision
  prompt: string;
}

export interface AnalysisResult {
  description: string;
  category: string;
  tags: string[];
}

/**
 * Suggested categories shown to the model as examples.
 * The model is free to invent new ones if none of these fit.
 */
const SUGGESTED_CATEGORIES = [
  'seasons',
  'holidays',
  'shelves',
  'tea holders',
  'houses',
  'animals',
  'spiritual',
  'signs',
  'frames',
  'organizers',
  'jewelry',
  'other'
];

/**
 * Fallback heuristic categorizer based on filenames and path keywords.
 */
export function heuristicAnalyze(fileName: string, originalZip: string): AnalysisResult {
  const cleanName = path.basename(fileName, path.extname(fileName));
  const words = cleanName.toLowerCase().replace(/[^a-z0-9]/g, ' ').split(/\s+/).filter(Boolean);
  
  // Also include folder/ZIP words
  const zipWords = originalZip.toLowerCase().replace(/[^a-z0-9]/g, ' ').split(/\s+/).filter(Boolean);
  const allWords = [...words, ...zipWords];

  let category = 'other';
  const matchedCategories: { cat: string; score: number }[] = [];

  // Keywords definitions
  const keywords: Record<string, string[]> = {
    seasons: ['spring', 'summer', 'autumn', 'fall', 'winter', 'solstice', 'equinox'],
    holidays: ['christmas', 'halloween', 'easter', 'thanksgiving', 'valentine', 'halloween', 'santa', 'spooky', 'pumpkin', 'egg', 'holiday', 'festive'],
    shelves: ['shelf', 'shelves', 'rack', 'organizer', 'tray', 'holder'],
    'tea holders': ['tea', 'candle', 'tealight', 'coasters', 'cup', 'mug', 'tea holder'],
    houses: ['house', 'cabin', 'cottage', 'castle', 'building', 'birdhouse', 'home', 'facade'],
    animals: ['cat', 'dog', 'bird', 'bear', 'deer', 'wolf', 'rabbit', 'lion', 'tiger', 'fox', 'butterfly', 'bee', 'owl', 'squirrel', 'animal', 'wildlife'],
    spiritual: ['mandala', 'cross', 'spiritual', 'buddha', 'yoga', 'chakra', 'zen', 'witch', 'pagan', 'celestial', 'moon', 'stars', 'tarot', 'amulet', 'hamsa']
  };

  for (const [cat, keys] of Object.entries(keywords)) {
    let score = 0;
    for (const word of allWords) {
      if (keys.includes(word)) {
        score += 2;
      } else if (keys.some(k => word.includes(k) || k.includes(word))) {
        score += 1;
      }
    }
    if (score > 0) {
      matchedCategories.push({ cat, score });
    }
  }

  if (matchedCategories.length > 0) {
    matchedCategories.sort((a, b) => b.score - a.score);
    category = matchedCategories[0].cat;
  }

  // Generate description based on keywords
  const descWords = words.map(w => w.charAt(0).toUpperCase() + w.slice(1));
  const description = `Laser cut design file representing a ${descWords.join(' ')}. Filename: ${fileName}.`;

  return {
    description,
    category,
    tags: Array.from(new Set([...words, category])).filter(t => t.length > 2)
  };
}

/**
 * Normalizes a raw category string from the AI: lowercase, trimmed, max 30 chars.
 * Does NOT reject unknown categories — that's the whole point.
 */
function normalizeCategory(raw: string): string {
  if (!raw || typeof raw !== 'string') return 'other';
  return raw.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').slice(0, 30) || 'other';
}

/**
 * Sends file to the configured Local AI for categorization and descriptions.
 */
export async function analyzeAsset(
  filePath: string,
  originalZip: string,
  config: AIConfig
): Promise<AnalysisResult> {
  if (!config.enabled) {
    return heuristicAnalyze(filePath, originalZip);
  }

  try {
    const ext = path.extname(filePath).toLowerCase();
    const isSvg = ext === '.svg';
    const isPng = ext === '.png';

    if (!isSvg && !isPng) {
      return heuristicAnalyze(filePath, originalZip);
    }

    let fileData = '';
    let mimeType = '';

    if (isPng) {
      const buffer = fs.readFileSync(filePath);
      fileData = buffer.toString('base64');
      mimeType = 'image/png';
    } else {
      // SVG - read as text (up to first 500 lines to prevent blowing up context)
      const text = fs.readFileSync(filePath, 'utf-8');
      fileData = text.split('\n').slice(0, 500).join('\n');
    }

    const defaultPrompt = `
You are an expert assistant helping organize a personal library of laser cutting design files.

CONTEXT:
These files are SVG or PNG designs made for laser cutters and vinyl cutters (e.g. Glowforge, xTool, Lightburn, Silhouette, Cricut). They are flat line-art vector paths representing objects to be cut from materials like wood, acrylic, leather, or paper. Common design types include: decorative shelves, tea light holders, candle holders, seasonal decorations, holiday ornaments, wall hangings, mandala art, animal silhouettes, fairy houses, miniature cottages, name signs, photo frames, organizers, and jewelry.

ANALYZE THIS FILE:
- File Name: "${path.basename(filePath)}"
- Original Source: "${originalZip}"
${isSvg ? `- SVG XML Code Snippet:\n\`\`\`xml\n${fileData}\n\`\`\`` : ''}

YOUR TASK:
Provide a structured JSON response with:
1. "description": 1-2 sentences describing the visual elements someone would see in the finished, assembled cut design. Mention specific motifs (e.g. crescent moon, pine tree, butterflies, shelf with heart cutouts). Be concrete and visual, not generic.
2. "category": A short, lowercase category label (1-3 words). Use one of these suggestions if it fits: [${SUGGESTED_CATEGORIES.join(', ')}]. You are free to create a new category if none of these accurately describe this design.
3. "tags": An array of 3-7 lowercase keywords covering the object type, style, theme, and intended use.

Respond ONLY with valid JSON. No markdown, no explanation:
{
  "description": "...",
  "category": "...",
  "tags": ["...", "..."]
}
`;

    // Build the active prompt: custom instructions become the system context,
    // and the structured analysis task always runs.
    const systemMessage = config.prompt
      ? config.prompt.trim()
      : 'You are an expert assistant helping organize a library of laser cutting design files. Be precise, visual, and concise.';

    const userPrompt = defaultPrompt.trim();

    let responseText = '';

    if (config.provider === 'ollama') {
      const ollamaEndpoint = `${config.endpoint.replace(/\/+$/, '')}/api/generate`;

      // Prepend system context before the analysis task for Ollama
      const fullPrompt = `SYSTEM:\n${systemMessage}\n\n${userPrompt}`;

      const payload: any = {
        model: config.model,
        prompt: fullPrompt,
        stream: false,
        options: { temperature: 0.1 }
      };

      // Ollama vision models accept base64 image strings in "images" array (only for PNG)
      if (isPng && fileData) {
        payload.images = [fileData];
      }

      // Enforce JSON format in Ollama if version supports it
      payload.format = 'json';

      const res = await fetch(ollamaEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(`Ollama response error: ${res.statusText}`);
      }

      const json = await res.json();
      responseText = json.response;
    } else {
      // OpenAI-compatible protocol
      const openaiEndpoint = `${config.endpoint.replace(/\/+$/, '')}/v1/chat/completions`;

      const messages: any[] = [
        // System message carries the custom instructions (or default context)
        { role: 'system', content: systemMessage },
      ];

      let userContent: any = userPrompt;

      if (isPng && fileData) {
        userContent = [
          { type: 'text', text: userPrompt },
          {
            type: 'image_url',
            image_url: { url: `data:${mimeType};base64,${fileData}` }
          }
        ];
      }

      messages.push({ role: 'user', content: userContent });

      let res = await fetch(openaiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.model,
          messages,
          temperature: 0.1,
          response_format: { type: 'json_object' }
        })
      });

      // If it fails (e.g. 400 Bad Request due to unsupported response_format), retry without response_format
      if (!res.ok) {
        console.warn(`Local OpenAI API failed with response_format, retrying without it...`);
        res = await fetch(openaiEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: config.model,
            messages,
            temperature: 0.1
          })
        });
      }

      if (!res.ok) {
        const errorBody = await res.text().catch(() => '');
        throw new Error(`Local OpenAI response error ${res.status}: ${res.statusText}. Response: ${errorBody}`);
      }

      const json = await res.json();
      responseText = json.choices?.[0]?.message?.content || '';
    }

    // Clean up response if there are markdown json blocks (e.g. ```json ... ```)
    let cleanedText = responseText.trim();
    if (cleanedText.startsWith('```')) {
      cleanedText = cleanedText.replace(/^```(json)?\n/, '').replace(/\n```$/, '');
    }

    const result = JSON.parse(cleanedText);
    
    // Validate fields and normalize
    const category = normalizeCategory(result.category);

    return {
      description: result.description || `Design from ${originalZip}`,
      category,
      tags: Array.isArray(result.tags) ? result.tags.map((t: string) => t.toLowerCase().trim()) : []
    };

  } catch (error) {
    console.error(`AI analysis failed for ${filePath}, using heuristics:`, error);
    return heuristicAnalyze(filePath, originalZip);
  }
}
