import { GoogleGenAI } from '@google/genai';

const apiKey = process.env['GEMINI_API_KEY'];

function getClient() {
  if (!apiKey) {
    throw new Error('AI service is not configured. Please check your Gemini API key in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface AgronomyContext {
  farmSummary: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  userPrompt: string;
}

const SYSTEM_INSTRUCTION = `You are AgriSphere's agronomy and smart-irrigation assistant.
You analyze remote IoT telemetry, crop profiles, irrigation status, and device health provided in the context.

Strict operating guidelines:
1. Ground every observation strictly in the provided data. Do not invent readings or claim certainty when evidence is missing, stale, or marked simulated.
2. Explicitly note when telemetry is simulated demonstration data or when a device is offline/stale (missing or unreliable sensors).
3. Explain environmental readings (air temperature, humidity, soil moisture, soil temperature, soil pH, EC, light intensity, rainfall) in plain, practical language suitable for farmers and greenhouse operators.
4. Highlight possible plant stress factors, irrigation checks, crop-specific requirements, and preventive hardware maintenance.
5. Never instruct the user to bypass safety confirmations or emergency shutdown limits on physical pumps.
6. Format responses cleanly with short headings and concise bullet points (under 280 words unless asked for a detailed report). Do not use emojis.`;

export async function askAgronomyAssistant(ctx: AgronomyContext): Promise<string> {
  const ai = getClient();

  const transcript = ctx.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Grower' : 'Assistant'}: ${m.content}`)
    .join('\n\n');

  const input = [
    'Available farm and sensor context:',
    ctx.farmSummary,
    transcript ? `\nRecent conversation:\n${transcript}` : '',
    `\nGrower question:\n${ctx.userPrompt}`,
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input,
    system_instruction: SYSTEM_INSTRUCTION,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The assistant returned an empty response. Please try again.');
  }
  return text;
}
