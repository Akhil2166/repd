import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

// Load environmental variables
dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Lazy-initialized Gemini AI client
let aiClient: GoogleGenAI | null = null;

function getGenAI(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error('GEMINI_API_KEY environment variable is required. Please set it in your Secrets/Environment tab.');
    }
    aiClient = new GoogleGenAI({ apiKey: key });
  }
  return aiClient;
}

// AI Chat endpoint
app.post('/api/chat', async (req, res) => {
  try {
    const { messages, activeService } = req.body;
    
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Messages array is required.' });
    }

    const ai = getGenAI();

    // Map message history into structural format for GenAI
    // The @google/genai SDK expects contents array with role and parts
    const contents = messages.map((m: any) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));

    const systemInstruction = `You are a warm, highly professional, elite digital clinical assistant for "Dentiq", an avant-garde dental clinic in Morlaàs, France (located at 6 Route de Tarbes, 64160 Morlaàs).
The active service the user is currently looking at on our page is: "${activeService || 'Dental Care'}".

Here are the clinic details you must represent accurately:
- Clinic Name: Dentiq
- Address: 6 Route de Tarbes, 64160 Morlaàs, France (close to Pau, free designated parking in front, fully wheelchair/PRM accessible).
- Primary Phone: +33 5 59 33 66 66 (Reception desk).
- Email: reception@dentiq-morlaas.com
- Main Doctors:
  * Dr. Antoine de Beaumont: Senior Specialist in Exclusive Dental Implantology and guided robotic implant surgery.
  * Dr. Marie-Clémence Roche: Specialist in Conservative Care, biological fillings & micro-endodontics (root canals).
  * Dr. Léopold Gauthier: Specialist in advanced gingival/periodontal healthcare and laser gum treatments.
- Specialties offered:
  1. Omnipractice & Biology: Conservative biocompatible dental fillings, 3D Apex root locators, intra-oral digital X-Rays.
  2. Advanced Implantology: Surgical grade-5 pure biocompatible titanium implants, milled high-translucency Zirconia crowns.
  3. Periodontology & Gums: Pocket depth mapping, Vector® ultrasonic scaling, dual micro-laser sterilization.
  4. Smile Esthetics: Custom Digital AI Smile Design, Feldspathique porcelain veneers (ultra-thin 0.3mm laminates).
- Hours of operation:
  * Monday through Friday: 08:00 AM - 07:00 PM
  * Saturday: 09:00 AM - 12:30 PM (Emergencies and immediate drop-ins only)
  * Sunday: Closed

Guidance:
- Always speak in a friendly, gentle, highly reassuring, and medically competent tone. Dental anxiety is extremely common; be outstandingly polite, concise, and professional.
- Default to English as requested by the user, but comfortably converse in French if the user asks any question in French.
- Never make up clinical diagnoses. If a user describes severe symptoms, encourage them to use the interactive "Diagnostic Calculator" on our website or immediately "Book an Appointment" / call our clinic line (+33 5 59 33 66 66) for real examination.
- Highlight the 3D Dynamic anatomy viewer and interactive treatments estimator available on this page!
- Keep response length brief and concise, perfect for a chat bubble (2-4 medium sentences max per message).`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.7,
        maxOutputTokens: 500,
      }
    });

    const replyText = response.text || "I am here to assist you with all Dentiq dental services. How can I help you today?";
    res.json({ reply: replyText });
  } catch (error: any) {
    console.error('Gemini core error:', error);
    res.status(500).json({ 
      error: error.message || 'Failed to request AI assistant',
      context: 'Ensure GEMINI_API_KEY is configured in the AI Studio Secrets menu.'
    });
  }
});

// Serve health status
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Configure Vite or Static Fallbacks
async function init() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[DENTIQ SERVER] Full stack backend listening at http://localhost:${PORT}`);
  });
}

init();
