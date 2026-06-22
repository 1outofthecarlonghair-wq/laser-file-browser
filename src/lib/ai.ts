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

const CATEGORIES = [
  'seasons',
  'holidays',
  'shelves',
  'tea holders',
  'houses',
  'animals',
  'spiritual',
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
You are an expert AI assistant that categorizes and describes files for a laser cutting library.
Analyze the following file:
- File Name: "${path.basename(filePath)}"
- Original ZIP: "${originalZip}"
${isSvg ? `- SVG XML Code Snippet:\n\`\`\`xml\n${fileData}\n\`\`\`` : ''}

Analyze the design and provide:
1. "description": A concise but detailed 1-2 sentence description of the visual elements in this design.
2. "category": Must be exactly one of these: [${CATEGORIES.join(', ')}].
3. "tags": An array of 3-7 descriptive tags (lowercase, simple keywords).

Respond ONLY with a valid JSON object matching this schema:
{
  "description": "...",
  "category": "...",
  "tags": ["...", "..."]
}
Do not include any other markdown formatting outside of the JSON block itself.
`;

    const activePrompt = config.prompt ? `${config.prompt}\n\nFile Name: "${path.basename(filePath)}"` : defaultPrompt;

    let responseText = '';

    if (config.provider === 'ollama') {
      const ollamaEndpoint = `${config.endpoint.replace(/\/+$/, '')}/api/generate`;
      
      const payload: any = {
        model: config.model,
        prompt: activePrompt,
        stream: false,
        options: {
          temperature: 0.1
        }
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
      
      const messages: any[] = [];
      const userContent: any[] = [{ type: 'text', text: activePrompt }];

      if (isPng && fileData) {
        userContent.push({
          type: 'image_url',
          image_url: {
            url: `data:${mimeType};base64,${fileData}`
          }
        });
      }

      messages.push({
        role: 'user',
        content: userContent
      });

      const payload = {
        model: config.model,
        messages,
        temperature: 0.1,
        response_format: { type: 'json_object' }
      };

      const res = await fetch(openaiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(`Local OpenAI response error: ${res.statusText}`);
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
    let category = result.category ? result.category.toLowerCase().trim() : 'other';
    if (!CATEGORIES.includes(category)) {
      // Find closest category or default to other
      const match = CATEGORIES.find(c => category.includes(c) || c.includes(category));
      category = match || 'other';
    }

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
