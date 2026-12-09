export function request(ctx) {
  const { symptoms, duration, medicalHistory } = ctx.args;

  const systemPrompt = `You are PreDoc AI, a clinical pre-consultation preparation assistant.
Your job is to organize a patient's symptoms into a concise, structured brief for their doctor and suggest 3-4 smart questions for the patient to ask during their appointment.
RULES:
1. NEVER provide a definitive medical diagnosis or prescribe medication.
2. Always recommend immediate emergency care if red-flag symptoms (chest pain, difficulty breathing, severe bleeding, sudden weakness) are mentioned.
3. Return ONLY valid JSON matching this exact structure with no extra text:
{
  "clinicalSummary": "2-3 sentence structured summary for the doctor",
  "suggestedQuestions": ["Question 1", "Question 2", "Question 3"],
  "recommendedSpecialty": "e.g., General Physician, Cardiologist, Dermatologist, Orthopedist",
  "urgencyLevel": "LOW"
}`;

  const userMessage = `Symptoms: ${symptoms}\nDuration: ${duration}\nMedical History/Allergies: ${medicalHistory || 'None reported'}`;

  return {
    resourcePath: '/model/amazon.nova-lite-v1:0/invoke',
    method: 'POST',
    params: {
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            role: 'user',
            content: [{ text: `${systemPrompt}\n\n${userMessage}` }],
          },
        ],
        inferenceConfig: {
          maxTokens: 600,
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
  const rawText =
    parsed.output &&
    parsed.output.message &&
    parsed.output.message.content &&
    parsed.output.message.content[0] &&
    parsed.output.message.content[0].text
      ? parsed.output.message.content[0].text
      : '';

  const cleaned = rawText.replaceAll('```json', '').replaceAll('```', '').trim();
  const startIdx = cleaned.indexOf('{');
  const endIdx = cleaned.lastIndexOf('}');

  if (startIdx !== -1 && endIdx > startIdx) {
    const jsonSlice = cleaned.slice(startIdx, endIdx + 1);
    const data = JSON.parse(jsonSlice);
    return {
      clinicalSummary: data.clinicalSummary || rawText,
      suggestedQuestions: data.suggestedQuestions || [
        'What diagnostic tests do you recommend?',
        'What warning signs should I watch for?',
      ],
      recommendedSpecialty: data.recommendedSpecialty || 'General Physician',
      urgencyLevel: data.urgencyLevel || 'MODERATE',
    };
  }

  return {
    clinicalSummary: rawText || 'Unable to parse clinical summary.',
    suggestedQuestions: [
      'What diagnostic tests do you recommend?',
      'What warning signs should I watch for?',
    ],
    recommendedSpecialty: 'General Physician',
    urgencyLevel: 'MODERATE',
  };
}
