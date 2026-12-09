'use client';

import { useState } from 'react';
import { generateClient } from 'aws-amplify/data';
import { useAuthenticator } from '@aws-amplify/ui-react';
import type { Schema } from '@/amplify/data/resource';

const client = generateClient<Schema>();

const SAMPLE_DOCTORS = [
  {
    id: 'doc-1',
    name: 'Dr. Ananya Sharma',
    specialty: 'General Physician',
    hospital: 'City Care Multispecialty',
    slot: 'Tomorrow, 10:30 AM',
    fee: '₹500',
  },
  {
    id: 'doc-2',
    name: 'Dr. Rajesh Verma',
    specialty: 'Cardiologist',
    hospital: 'Heart & Vascular Institute',
    slot: 'Tomorrow, 2:00 PM',
    fee: '₹900',
  },
  {
    id: 'doc-3',
    name: 'Dr. Priya Nair',
    specialty: 'Dermatologist',
    hospital: 'Skin & Wellness Center',
    slot: 'Thursday, 11:15 AM',
    fee: '₹700',
  },
];

const QUICK_PRESETS = [
  {
    label: 'Fever & Dry Cough',
    symptoms: 'Persistent dry cough, mild evening fever (100.4°F), and body fatigue',
    duration: '4 days',
    history: 'None',
  },
  {
    label: 'Migraine & Eye Strain',
    symptoms: 'Throbbing headache on the right side, sensitivity to bright screens, mild nausea',
    duration: '2 days',
    history: 'History of seasonal allergies',
  },
];

export default function HomePage() {
  const { user, signOut } = useAuthenticator();

  const [symptoms, setSymptoms] = useState('');
  const [duration, setDuration] = useState('');
  const [history, setHistory] = useState('');
  const [loading, setLoading] = useState(false);
  const [brief, setBrief] = useState<{
    clinicalSummary?: string | null;
    suggestedQuestions?: (string | null)[] | null;
    recommendedSpecialty?: string | null;
    urgencyLevel?: string | null;
  } | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [bookedDoctor, setBookedDoctor] = useState<string | null>(null);

  function applyPreset(preset: (typeof QUICK_PRESETS)[0]) {
    setSymptoms(preset.symptoms);
    setDuration(preset.duration);
    setHistory(preset.history);
  }

  async function handleGenerateBrief(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setBookedDoctor(null);

    try {
      const { data: aiData } = await client.queries.generatePreVisitBrief({
        symptoms,
        duration,
        medicalHistory: history,
      });

      if (aiData) {
        setBrief(aiData);
        const { data: savedSession } = await client.models.PreVisitSession.create({
          symptoms,
          duration,
          severity: (aiData.urgencyLevel as 'LOW' | 'MODERATE' | 'HIGH') || 'MODERATE',
          aiClinicalSummary: aiData.clinicalSummary || '',
          patientQuestions: (aiData.suggestedQuestions || []).filter(Boolean) as string[],
          recommendedSpecialty: aiData.recommendedSpecialty || 'General Physician',
          urgencyDisclaimer: 'AI-generated pre-visit brief. Not a medical diagnosis.',
        });
        if (savedSession) setSessionId(savedSession.id);
      }
    } catch (err) {
      console.error('Error generating brief:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleBookDoctor(doc: (typeof SAMPLE_DOCTORS)[0]) {
    if (!sessionId) return;
    await client.models.Appointment.create({
      doctorId: doc.id,
      doctorName: doc.name,
      preVisitSessionId: sessionId,
      slotTime: doc.slot,
      status: 'BOOKED',
    });
    setBookedDoctor(`${doc.name} (${doc.slot})`);
  }

  return (
    <div className="min-h-screen bg-[#F4F8FB] text-[#082442]">
      {/* Brand Top Accent Strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#082442] via-[#0099D6] to-[#00B89C]" />

      {/* Clean White Header Matching Logo Canvas */}
      <header className="bg-white/95 backdrop-blur border-b border-slate-200/80 sticky top-0 z-10 shadow-xs">
        <div className="max-w-6xl mx-auto px-6 py-3 flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo.png"
              alt="PreDoc AI"
              className="h-11 w-11 object-contain rounded-xl bg-white p-0.5 border border-slate-100 shadow-2xs"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight text-[#082442]">
                  PreDoc <span className="text-[#0099D6]">AI</span>
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-gradient-to-r from-[#0099D6]/10 to-[#00B89C]/15 text-[#082442] px-2.5 py-0.5 rounded-full border border-[#0099D6]/25">
                  Powered by Bedrock
                </span>
              </div>
              <p className="text-[11px] font-medium tracking-wide uppercase text-slate-500">
                Pre-Visit Clinical Assistant &amp; Booking
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-[#082442] bg-[#F4F8FB] border border-slate-200 px-3.5 py-1.5 rounded-full">
              {user?.signInDetails?.loginId}
            </span>
            <button
              onClick={signOut}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#082442] hover:bg-[#0099D6] rounded-lg transition shadow-2xs"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="max-w-6xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Patient Symptom Intake */}
        <section className="lg:col-span-5 bg-white p-6 rounded-2xl shadow-sm border border-slate-200/90 space-y-5">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0099D6] bg-[#0099D6]/10 px-2.5 py-1 rounded-md">
              Step 1 · Patient Intake
            </span>
            <h2 className="text-lg font-bold text-[#082442] mt-2">Describe Your Symptoms</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Share your symptoms below or pick a quick preset to generate a clinical summary.
            </p>
          </div>

          {/* Quick Sample Presets */}
          <div className="flex flex-wrap gap-2">
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className="text-xs font-semibold px-3 py-1.5 rounded-full bg-[#F4F8FB] text-[#082442] hover:bg-[#0099D6]/10 hover:text-[#0099D6] border border-slate-200 hover:border-[#0099D6]/40 transition"
              >
                + {preset.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleGenerateBrief} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-[#082442] mb-1.5">
                Symptoms *
              </label>
              <textarea
                required
                rows={3}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="e.g., Persistent dry cough, mild fever in the evenings..."
                className="w-full bg-[#F4F8FB] text-[#082442] placeholder:text-slate-400 border border-slate-300 rounded-xl p-3 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099D6] focus:border-[#0099D6] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-[#082442] mb-1.5">
                Duration *
              </label>
              <input
                required
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g., 4 days"
                className="w-full bg-[#F4F8FB] text-[#082442] placeholder:text-slate-400 border border-slate-300 rounded-xl p-3 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099D6] focus:border-[#0099D6] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-[#082442] mb-1.5">
                Allergies / Medical History (Optional)
              </label>
              <input
                type="text"
                value={history}
                onChange={(e) => setHistory(e.target.value)}
                placeholder="e.g., Penicillin allergy, mild asthma"
                className="w-full bg-[#F4F8FB] text-[#082442] placeholder:text-slate-400 border border-slate-300 rounded-xl p-3 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099D6] focus:border-[#0099D6] transition"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-gradient-to-r from-[#082442] via-[#0077B6] to-[#0099D6] hover:from-[#0099D6] hover:to-[#00B89C] text-white text-sm font-bold rounded-xl shadow-sm transition-all disabled:opacity-50"
            >
              {loading ? 'Analyzing with Amazon Bedrock...' : 'Generate Doctor Brief & Questions'}
            </button>
          </form>
        </section>

        {/* Right Column: AI Clinical Output & Specialist Booking */}
        <section className="lg:col-span-7 space-y-6">
          {!brief ? (
            <div className="bg-white p-10 rounded-2xl border border-dashed border-[#0099D6]/40 text-center space-y-3 shadow-2xs">
              <img
                src="/logo.png"
                alt="PreDoc AI"
                className="h-16 w-16 mx-auto object-contain opacity-90"
              />
              <h3 className="text-base font-bold text-[#082442]">
                Your Pre-Consultation Brief Will Appear Here
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Enter your symptoms on the left to generate a structured clinical brief, smart doctor questions, and specialist booking options.
              </p>
            </div>
          ) : (
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-[#0099D6]/30 space-y-6">
              <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#008F7A] bg-[#00B89C]/15 px-2.5 py-1 rounded-md">
                    Step 2 · Clinical Output
                  </span>
                  <h2 className="text-lg font-bold text-[#082442] mt-1.5">
                    AI Pre-Consultation Brief
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="px-3 py-1 text-xs font-bold rounded-full bg-amber-100 text-amber-900">
                    Urgency: {brief.urgencyLevel}
                  </span>
                  <span className="px-3 py-1 text-xs font-bold rounded-full bg-[#0099D6]/15 text-[#082442]">
                    {brief.recommendedSpecialty}
                  </span>
                </div>
              </div>

              <div className="bg-gradient-to-br from-[#F4F8FB] to-[#EBF7FC] p-4 rounded-xl border border-[#0099D6]/20">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#082442] mb-1.5">
                  Doctor Clinical Summary
                </h3>
                <p className="text-sm text-slate-800 leading-relaxed">{brief.clinicalSummary}</p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-[#082442] mb-2.5">
                  Smart Questions to Ask Your Doctor
                </h3>
                <ul className="space-y-2">
                  {brief.suggestedQuestions?.map((q, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-sm text-slate-700 bg-[#F4F8FB] p-3 rounded-xl border border-slate-200/80"
                    >
                      <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#0099D6] to-[#00B89C] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="text-xs text-slate-500 italic">
                * Disclaimer: Generated by AI to organize your consultation; not a medical diagnosis.
              </p>

              {/* Specialist Booking Section */}
              <div className="pt-5 border-t border-slate-200 space-y-4">
                <h3 className="text-base font-bold text-[#082442]">
                  Step 3 · Book Specialist (Brief Attached)
                </h3>

                {bookedDoctor ? (
                  <div className="p-4 bg-[#00B89C]/15 border border-[#00B89C]/40 rounded-xl text-[#082442] text-sm font-semibold">
                    Appointment confirmed with {bookedDoctor}. Your pre-visit brief has been attached for the doctor.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {SAMPLE_DOCTORS.map((doc) => (
                      <div
                        key={doc.id}
                        className="border border-slate-200 rounded-xl p-4 bg-[#F4F8FB]/80 hover:border-[#0099D6] transition flex flex-col justify-between space-y-3"
                      >
                        <div>
                          <div className="flex justify-between items-start gap-1">
                            <p className="font-bold text-sm text-[#082442]">{doc.name}</p>
                            <span className="text-xs font-bold text-[#008F7A] bg-[#00B89C]/15 px-2 py-0.5 rounded">
                              {doc.fee}
                            </span>
                          </div>
                          <p className="text-xs text-[#0099D6] font-bold mt-0.5">{doc.specialty}</p>
                          <p className="text-xs text-slate-500 mt-1">{doc.hospital}</p>
                          <p className="text-xs text-[#082442] mt-2.5 font-medium bg-white px-2.5 py-1 rounded border border-slate-200">
                            {doc.slot}
                          </p>
                        </div>
                        <button
                          onClick={() => handleBookDoctor(doc)}
                          className="w-full py-2 text-xs font-bold bg-[#00B89C] hover:bg-[#0099D6] text-white rounded-lg transition shadow-2xs"
                        >
                          Book &amp; Share Brief
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}