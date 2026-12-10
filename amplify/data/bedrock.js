JavaScript
Bedrock · JS
// AppSync JS resolver for generatePreVisitBrief.
// Calls Amazon Nova Lite through the Bedrock *Converse* API.
// (The request body below is Converse-format, so it must go to /converse, not /invoke.)

const DEFAULT_QUESTIONS = [
  'What diagnostic tests do you recommend?',
  'What warning signs should I watch for?',
];

export function request(ctx) {
  const { symptoms, duration, medicalHistory } = ctx.args;

  const systemPrompt = `You are PreDoc AI, a clinical pre-consultation preparation assistant.
Your job is to organize a patient's symptoms into a concise, structured brief for their doctor and suggest 3-4 smart questions for the patient to ask during their appointment.
RULES:
1. NEVER provide a definitive medical diagnosis or prescribe medication.
2. If red-flag symptoms are mentioned (chest pain, difficulty breathing, severe bleeding, sudden weakness), set urgencyLevel to HIGH and say in the summary that immediate emergency care is advised.
3. urgencyLevel must be exactly one of: LOW, MODERATE, HIGH. Choose it based on the symptoms; do not default to any value.
4. Return ONLY one valid JSON object. No markdown, no code fences, no text before or after it. Do not use double quotes inside string values.
Use this exact structure:
{
  "clinicalSummary": "2-3 sentence structured summary for the doctor",
  "suggestedQuestions": ["Question 1", "Question 2", "Question 3"],
  "recommendedSpecialty": "One of: General Physician, Cardiologist, Dermatologist, Orthopedist, Neurologist, Pulmonologist, Gastroenterologist, ENT Specialist, Gynecologist, Pediatrician, Psychiatrist",
  "urgencyLevel": "LOW or MODERATE or HIGH"
}`;

  const userMessage = `Symptoms: ${symptoms}\nDuration: ${duration}\nMedical History/Allergies: ${medicalHistory || 'None reported'}`;

  return {
    resourcePath: '/model/amazon.nova-lite-v1:0/converse',
    method: 'POST',
    params: {
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        system: [{ text: systemPrompt }],
        messages: [
          {
            role: 'user',
            content: [{ text: userMessage }],
          },
        ],
        inferenceConfig: {
          maxTokens: 1000,
          temperature: 0.2,
        },
      }),
    },
  };
}

export function response(ctx) {
  if (ctx.error) {
    return { error: ctx.error.message };
  }

  if (ctx.result.statusCode !== 200) {
    return {
      error: `Bedrock HTTP ${ctx.result.statusCode}: ${ctx.result.body}`,
    };
  }

  const parsed = JSON.parse(ctx.result.body);
  const content =
    parsed.output && parsed.output.message && parsed.output.message.content
      ? parsed.output.message.content
      : [];

  // AppSync JS resolvers do not allow for/while loops or ++, so use map/join.
  const rawText = content.map((part) => (part && part.text ? part.text : '')).join('');

  const cleaned = rawText.replaceAll('```json', '').replaceAll('```', '').trim();
  const startIdx = cleaned.indexOf('{');
  const endIdx = cleaned.lastIndexOf('}');

  // Note: AppSync JS resolvers do not support try/catch, so a malformed JSON
  // reply from the model will surface as a GraphQL error in the app.
  if (startIdx !== -1 && endIdx > startIdx) {
    const data = JSON.parse(cleaned.slice(startIdx, endIdx + 1));

    const level = typeof data.urgencyLevel === 'string' ? data.urgencyLevel.toUpperCase() : '';
    const urgencyLevel = level === 'HIGH' || level === 'LOW' ? level : 'MODERATE';

    const questions = Array.isArray(data.suggestedQuestions)
      ? data.suggestedQuestions.filter((q) => typeof q === 'string' && q.trim().length > 0)
      : [];

    return {
      clinicalSummary:
        typeof data.clinicalSummary === 'string' && data.clinicalSummary.trim().length > 0
          ? data.clinicalSummary
          : rawText,
      suggestedQuestions: questions.length > 0 ? questions : DEFAULT_QUESTIONS,
      recommendedSpecialty:
        typeof data.recommendedSpecialty === 'string' && data.recommendedSpecialty.trim().length > 0
          ? data.recommendedSpecialty
          : 'General Physician',
      urgencyLevel,
    };
  }

  return {
    clinicalSummary: rawText || 'Unable to parse clinical summary.',
    suggestedQuestions: DEFAULT_QUESTIONS,
    recommendedSpecialty: 'General Physician',
    urgencyLevel: 'MODERATE',
  };
}
