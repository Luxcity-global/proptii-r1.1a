import { Injectable, Logger } from '@nestjs/common';
import { validateFileContent } from '../utils/file-content-validator';

/** Extracts structured applicant referencing fields from uploaded documents using Gemini Interactions/GenerateContent or OpenRouter. */
@Injectable()
export class ReferencingExtractionService {
  private readonly logger = new Logger(ReferencingExtractionService.name);

  async extractDocumentData(file?: Express.Multer.File, body?: any) {
    let cleanBase64 = '';
    let cleanMimeType = 'image/jpeg';

    if (file && file.buffer) {
      if (file.buffer.length === 0) {
        return { success: false, error: 'Document file is empty' };
      }
      const validation = validateFileContent(file.buffer, file.originalname, file.mimetype);
      if (!validation.valid) {
        return { success: false, error: validation.error || 'Prohibited or unsupported file format' };
      }
      cleanBase64 = file.buffer.toString('base64');
      cleanMimeType = validation.detectedType || file.mimetype || 'image/jpeg';
    } else if (body?.base64Data || body?.fileData || body?.base64) {
      const raw = body.base64Data || body.fileData || body.base64;
      if (typeof raw === 'string' && raw.includes(',')) {
        cleanBase64 = raw.split(',')[1];
        cleanMimeType = raw.split(',')[0].split(':')[1]?.split(';')[0] || body?.mimeType || 'image/jpeg';
      } else if (typeof raw === 'string') {
        cleanBase64 = raw;
        cleanMimeType = body?.mimeType || 'image/jpeg';
      }
      if (cleanBase64) {
        const buffer = Buffer.from(cleanBase64, 'base64');
        const validation = validateFileContent(buffer, undefined, cleanMimeType);
        if (!validation.valid) {
          return { success: false, error: validation.error || 'Prohibited or unsupported file format' };
        }
        cleanMimeType = validation.detectedType || cleanMimeType;
      }
    }

    if (!cleanBase64) {
      return { success: false, error: 'No document data provided' };
    }

    const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    const openRouterKey = process.env.OPENROUTER_API_KEY;

    let geminiBusy = false;
    if (geminiKey) {
      const interactionsResult = await this.extractWithGeminiInteractions(geminiKey, cleanBase64, cleanMimeType);
      if (interactionsResult.data) {
        return { success: true, data: interactionsResult.data };
      }
      geminiBusy = interactionsResult.busy;
    }

    if (geminiKey) {
      const candidateModels = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
      for (const model of candidateModels) {
        try {
          const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
            {
              method: 'POST',
              signal: AbortSignal.timeout(15000),
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      {
                        text: `Analyze this uploaded applicant document (passport, UK driving licence, payslip, utility bill, or employment contract) and extract any recognizable applicant referencing details.
Return strictly a valid JSON object matching this structure (use empty strings for unknown fields):
{
  "firstName": "",
  "lastName": "",
  "email": "",
  "phoneNumber": "",
  "dateOfBirth": "YYYY-MM-DD",
  "nationality": "",
  "employmentStatus": "Employed" | "Self-Employed" | "Student" | "Retired",
  "jobPosition": "",
  "companyDetails": "",
  "currentAddress": "",
  "monthlyIncome": ""
}`,
                      },
                      { inlineData: { mimeType: cleanMimeType, data: cleanBase64 } },
                    ],
                  },
                ],
                generationConfig: { responseMimeType: 'application/json' },
              }),
            },
          );

          if (response.ok) {
            const json = await response.json();
            const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) {
              const parsed = JSON.parse(text);
              this.logger.log(`AI Document Extraction succeeded with model ${model}`);
              return { success: true, data: parsed };
            }
          } else {
            const detail = await response.text().catch(() => '');
            this.logger.warn(`Gemini AI extraction HTTP ${response.status} with model ${model}: ${detail.slice(0, 300)}`);
          }
        } catch (err: any) {
          this.logger.warn(`Gemini AI extraction error with model ${model}: ${err?.message || err}`);
        }
      }
    }

    if (openRouterKey) {
      try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          signal: AbortSignal.timeout(15000),
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openRouterKey}`,
          },
          body: JSON.stringify({
            model: 'google/gemini-2.5-flash',
            messages: [
              {
                role: 'user',
                content: [
                  {
                    type: 'text',
                    text: 'Extract applicant details from this document. Return ONLY valid JSON with keys: firstName, lastName, email, phoneNumber, dateOfBirth, nationality, employmentStatus, jobPosition, companyDetails, currentAddress, monthlyIncome',
                  },
                  { type: 'image_url', image_url: { url: `data:${cleanMimeType};base64,${cleanBase64}` } },
                ],
              },
            ],
          }),
        });

        if (response.ok) {
          const json = await response.json();
          const content = json.choices?.[0]?.message?.content;
          if (content) {
            const match = content.match(/\{[\s\S]*\}/);
            if (match) {
              return { success: true, data: JSON.parse(match[0]) };
            }
          }
        } else {
          const detail = await response.text().catch(() => '');
          this.logger.warn(`OpenRouter AI extraction HTTP ${response.status}: ${detail.slice(0, 300)}`);
        }
      } catch (err: any) {
        this.logger.warn(`OpenRouter AI extraction error: ${err?.message || err}`);
      }
    }

    if (!geminiKey && !openRouterKey) {
      this.logger.warn('AI extraction skipped: no GEMINI_API_KEY, GOOGLE_API_KEY or OPENROUTER_API_KEY is configured');
      return { success: false, error: 'AI auto-fill is not configured on the server' };
    }

    if (geminiBusy) {
      return { success: false, error: 'The AI service is busy right now. Please try again in a minute' };
    }

    return { success: false, error: 'AI could not read this document' };
  }

  private async extractWithGeminiInteractions(
    apiKey: string,
    base64: string,
    mimeType: string,
  ): Promise<{ data: Record<string, string> | null; busy: boolean }> {
    let busy = true;
    const configured = (process.env.GEMINI_MODEL || '').split(',').map((m) => m.trim()).filter(Boolean);
    const models = configured.length
      ? configured
      : [
          'gemini-3.8-flash',
          'gemini-3.5-flash',
          'gemini-3.5-flash-lite',
          'gemini-3.1-flash-lite',
          'gemini-2.5-flash-lite',
          'gemini-flash-latest',
        ];
    const deadline = Date.now() + 75000;

    const fields = [
      'firstName', 'lastName', 'email', 'phoneNumber', 'dateOfBirth', 'nationality',
      'employmentStatus', 'jobPosition', 'companyDetails', 'currentAddress', 'monthlyIncome',
    ];
    const schema = {
      type: 'object',
      properties: Object.fromEntries(fields.map((f) => [f, { type: 'string' }])),
    };
    const mediaType = mimeType === 'application/pdf' ? 'document' : 'image';
    const prompt = `Analyze this uploaded applicant document (passport, UK driving licence, national ID, payslip, P60, bank statement, utility bill, council tax bill, tenancy agreement, or employment contract) and extract any recognizable applicant referencing details.
Use empty strings for anything not present. Format dateOfBirth as YYYY-MM-DD. employmentStatus must be one of "Employed", "Self-Employed", "Student", "Retired" or empty. monthlyIncome is the gross monthly amount as digits only. currentAddress is the full postal address on one line.`;

    for (const model of models) {
      const remaining = deadline - Date.now();
      if (remaining < 5000) {
        this.logger.warn('Gemini Interactions: time budget exhausted before trying all models');
        break;
      }
      try {
        const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
            'Api-Revision': '2026-05-20',
          },
          body: JSON.stringify({
            model,
            store: false,
            input: [
              { type: mediaType, data: base64, mime_type: mimeType },
              { type: 'text', text: prompt },
            ],
            response_format: { type: 'text', mime_type: 'application/json', schema },
          }),
          signal: AbortSignal.timeout(Math.min(45000, remaining)),
        });

        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          this.logger.warn(`Gemini Interactions HTTP ${response.status} with model ${model}: ${detail.slice(0, 300)}`);
          if (response.status !== 503 && response.status !== 429) busy = false;
          continue;
        }

        const json: any = await response.json();
        const outputs = (json.steps || []).filter((s: any) => s?.type === 'model_output');
        const text = outputs.length
          ? (outputs[outputs.length - 1].content || []).find((c: any) => c?.type === 'text')?.text
          : undefined;
        if (!text) {
          this.logger.warn(`Gemini Interactions returned no text with model ${model}`);
          busy = false;
          continue;
        }

        const parsed = JSON.parse(text);
        this.logger.log(`AI Document Extraction succeeded with model ${model} (Interactions API)`);
        return { data: parsed, busy: false };
      } catch (err: any) {
        this.logger.warn(`Gemini Interactions error with model ${model}: ${err?.message || err}`);
        if (err?.name !== 'TimeoutError') busy = false;
      }
    }

    return { data: null, busy };
  }
}
