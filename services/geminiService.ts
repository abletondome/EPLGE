import { GoogleGenAI } from "@google/genai";
import { AiAnalysisData } from "../types";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

// Helper to handle Quota Exceeded (429) with exponential backoff
const withRetry = async <T>(fn: () => Promise<T>, retries = 3, backoff = 2000): Promise<T | null> => {
  if (!apiKey) return null;
  try {
    return await fn();
  } catch (error: any) {
    // Check for 429 or quota related messages
    const isQuotaError = 
      error.status === 429 || 
      error.toString().includes('429') || 
      error.message?.includes('quota') || 
      error.message?.includes('RESOURCE_EXHAUSTED');

    if (retries > 0 && isQuotaError) {
      console.warn(`Quota exceeded. Retrying in ${backoff}ms... (Retries left: ${retries})`);
      await new Promise(resolve => setTimeout(resolve, backoff));
      return withRetry(fn, retries - 1, backoff * 2);
    }
    
    // Log other errors or final failure
    if (isQuotaError) {
        console.warn("Gemini API Quota Exhausted - skipping request.");
    } else {
        console.error("Gemini API Error:", error);
    }
    return null;
  }
};

export const getTrackAnalysis = async (trackName: string): Promise<AiAnalysisData | null> => {
  return withRetry(async () => {
    const model = 'gemini-2.5-flash';
    const prompt = `
      Te egy professzionális hangmérnök és zenei elemző AI vagy.
      A feladatod elemezni ezt a zeneszámot a címe alapján: "${trackName}".
      
      Kérlek, add vissza az eredményt JSON formátumban a következő szerkezettel:
      {
        "summary": "Egy nagyon rövid, 1 mondatos magyar leírás a dal hangulatáról.",
        "genre": "A dal műfaja (pl. Deep House, Rock, Classical)",
        "bpm": "Becsült tempó (szám)",
        "key": "Becsült hangnem (pl. C Minor)",
        "mood": "Hangulat (pl. Melankólikus, Energetikus)",
        "mastering": {
          "lowGain": szám -3 és 3 között (basszus kompenzáció),
          "midGain": szám -3 és 3 között (közép kiemelés/vágás),
          "highGain": szám -3 és 3 között (magas fény),
          "compressionRatio": szám 12 és 20 között (dinamika csökkentés mértéke)
        }
      }
      
      Ha a dal ismeretlen, találj ki hihető értékeket a fájlnév stílusa alapján.
    `;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });

    const text = response.text;
    if (!text) return null;

    return JSON.parse(text) as AiAnalysisData;
  }, 3, 2000); // 3 retries, start waiting 2s
};

export const getSmartNextTrack = async (currentTrack: string, availableTracks: string[]): Promise<string | null> => {
  if (availableTracks.length === 0) return null;
  
  return withRetry(async () => {
    // Using flash-lite for low latency response
    const model = 'gemini-flash-lite-latest';
    const prompt = `
      You are a DJ. 
      Current song: "${currentTrack}".
      Available songs: ${JSON.stringify(availableTracks)}.
      
      Pick the ONE best next song from the list to maintain a cool flow.
      Return ONLY the exact name of the song string from the list. Nothing else.
    `;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
    });

    return response.text?.trim() || null;
  }, 2, 1000);
};

export const generateCoverImage = async (genre: string, mood: string): Promise<string | null> => {
  // Image generation is expensive and has stricter limits
  return withRetry(async () => {
    const model = 'gemini-2.5-flash-image';
    const prompt = `
      Create a high quality, artistic, abstract, digital art album cover for a music track.
      Genre: ${genre}.
      Mood: ${mood}.
      Style: Minimalist, futuristic, 4k resolution, cinematic lighting.
      No text on the image.
    `;

    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [{ text: prompt }]
      }
    });

    if (response.candidates && response.candidates[0].content.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
          const base64EncodeString = part.inlineData.data;
          return `data:image/png;base64,${base64EncodeString}`;
        }
      }
    }
    
    return null;
  }, 1, 5000); // Only 1 retry for images, wait 5s to let quota cool down
};