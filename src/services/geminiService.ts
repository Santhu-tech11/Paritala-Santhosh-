import { GoogleGenAI, Type } from "@google/genai";

const getAI = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Please set it in your environment variables.");
  }
  return new GoogleGenAI({ apiKey });
};

export interface LegalArgumentResult {
  summary: string;
  issues: string[];
  plaintiffArguments: string;
  defendantArguments: string;
  counterArguments: string;
  caseLaws: string[];
  judgmentPrediction: string;
}

export async function generateLegalArguments(
  facts: string,
  jurisdiction: string,
  areaOfLaw: string,
  side: string
): Promise<LegalArgumentResult> {
  const ai = getAI();
  const prompt = `
    Analyze the following legal case details and generate a structured legal argument using the IRAC (Issue, Rule, Application, Conclusion) method.
    
    Case Facts: ${facts}
    Jurisdiction: ${jurisdiction}
    Area of Law: ${areaOfLaw}
    User's Side: ${side}
    
    Please provide the output in the following JSON structure:
    {
      "summary": "A concise summary of the case facts.",
      "issues": ["List of key legal issues identified"],
      "plaintiffArguments": "Detailed structured arguments for the Plaintiff using IRAC.",
      "defendantArguments": "Detailed structured arguments for the Defendant using IRAC.",
      "counterArguments": "Potential counterarguments and rebuttals.",
      "caseLaws": ["Relevant landmark case laws and legal provisions (e.g., IPC, Constitution sections)"],
      "judgmentPrediction": "A professional prediction of the likely judgment based on current laws."
    }
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          issues: { type: Type.ARRAY, items: { type: Type.STRING } },
          plaintiffArguments: { type: Type.STRING },
          defendantArguments: { type: Type.STRING },
          counterArguments: { type: Type.STRING },
          caseLaws: { type: Type.ARRAY, items: { type: Type.STRING } },
          judgmentPrediction: { type: Type.STRING },
        },
        required: ["summary", "issues", "plaintiffArguments", "defendantArguments", "counterArguments", "caseLaws", "judgmentPrediction"],
      },
    },
  });

  return JSON.parse(response.text || "{}");
}
