import { type ClientSchema, a, defineData } from '@aws-amplify/backend';

const schema = a.schema({
  PreVisitSession: a
    .model({
      symptoms: a.string().required(),
      duration: a.string().required(),
      severity: a.enum(['LOW', 'MODERATE', 'HIGH']),
      aiClinicalSummary: a.string(),
      patientQuestions: a.string().array(),
      recommendedSpecialty: a.string(),
      urgencyDisclaimer: a.string(),
    })
    .authorization((allow) => [allow.owner(), allow.group('Doctors').to(['read'])]),

  Doctor: a
    .model({
      name: a.string().required(),
      specialty: a.string().required(),
      hospital: a.string().required(),
      consultationFee: a.integer().required(),
      availableSlots: a.string().array(),
    })
    .authorization((allow) => [
      allow.authenticated().to(['read']),
      allow.group('Doctors'),
    ]),

  Appointment: a
    .model({
      doctorId: a.string().required(),
      doctorName: a.string().required(),
      preVisitSessionId: a.string().required(),
      slotTime: a.string().required(),
      status: a.enum(['BOOKED', 'COMPLETED', 'CANCELLED']),
    })
    .authorization((allow) => [allow.owner(), allow.group('Doctors').to(['read', 'update'])]),

  PreVisitAIResponse: a.customType({
    clinicalSummary: a.string(),
    suggestedQuestions: a.string().array(),
    recommendedSpecialty: a.string(),
    urgencyLevel: a.string(),
    error: a.string(),
  }),

  generatePreVisitBrief: a
    .query()
    .arguments({
      symptoms: a.string().required(),
      duration: a.string().required(),
      medicalHistory: a.string(),
    })
    .returns(a.ref('PreVisitAIResponse'))
    .authorization((allow) => [allow.authenticated()])
    .handler(
      a.handler.custom({
        entry: './bedrock.js',
        dataSource: 'bedrockDS',
      })
    ),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});
