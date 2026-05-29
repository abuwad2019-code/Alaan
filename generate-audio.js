import { GoogleGenAI, Modality } from '@google/genai';
import fs from 'fs';
import path from 'path';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function generateAudio(text, filename) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' }, // Kore is a female voice
            },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
      const dir = path.join(process.cwd(), 'public', 'audio');
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(path.join(dir, `${filename}.wav`), Buffer.from(base64Audio, 'base64'));
      console.log(`Successfully generated ${filename}.wav`);
    } else {
      console.error(`Failed to generate audio for ${filename}`);
    }
  } catch (error) {
    console.error(`Error generating ${filename}:`, error);
  }
}

async function main() {
  await generateAudio("الرمز الذي أدخلته غير صحيح. يرجى التأكد من الرمز والمحاولة مرة أخرى.", "invalid");
  await generateAudio("المشترك الذي تحاول الاتصال به الان خارج نطاق التغطية .", "offline");
  await generateAudio("المشترك مشغول الان بجلسة أخرى . يرجى المحاولة لاحقاً.", "busy");
}

main();
