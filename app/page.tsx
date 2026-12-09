'use client';

import { useState, useEffect, useCallback } from 'react';
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import type { AuthUser } from 'aws-amplify/auth';
import { Authenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import type { Schema } from '@/amplify/data/resource';
import outputs from '@/amplify_outputs.json';

Amplify.configure(outputs);

const client = generateClient<Schema>();

type PreVisitSessionItem = Schema['PreVisitSession']['type'];
type Urgency = 'LOW' | 'MODERATE' | 'HIGH';
type Tab = 'new' | 'history' | 'profile';

interface BriefResult {
  clinicalSummary: string;
  suggestedQuestions: string[];
  recommendedSpecialty: string;
  urgencyLevel: Urgency;
}

interface PatientProfile {
  age: string;
  gender: string;
  bloodGroup: string;
  weight: string;
  allergies: string;
  previousOperations: string;
}

const EMPTY_PROFILE: PatientProfile = {
  age: '',
  gender: '',
  bloodGroup: '',
  weight: '',
  allergies: '',
  previousOperations: '',
};

const urgencyBadge = (level?: string | null) => {
  if (level === 'HIGH') return 'bg-red-100 text-red-800 border-red-300';
  if (level === 'LOW') return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  return 'bg-amber-100 text-amber-800 border-amber-300';
};

const tabClass = (active: boolean) =>
  `px-3 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-1.5 ${
    active ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
  }`;

// Defined outside the component so it is not re-created (and remounted) on every render.
const authComponents = {
  Header() {
    return (
      <div className="flex flex-col items-center pt-6 pb-2">
        <img src="/logo.png" alt="PreDoc AI Logo" className="h-14 w-auto mb-2" />
        <p className="text-sm text-slate-500">Clinical Pre-Consultation Assistant</p>
      </div>
    );
  },
};

interface DashboardProps {
  user?: AuthUser;
  signOut?: () => void;
}

// All data logic lives here, so it only runs AFTER the user has signed in.
function Dashboard({ user, signOut }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<Tab>('new');

  // New brief form
  const [symptoms, setSymptoms] = useState('');
  const [duration, setDuration] = useState('');
  const [medicalHistory, setMedicalHistory] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BriefResult | null>(null);
  const [error, setError] = useState('');
  const [saveWarning, setSaveWarning] = useState('');

  // Profile (stored per user, so accounts sharing one browser don't see each other's data)
  const profileKey = `predoc_patient_profile_${user?.userId ?? 'guest'}`;
  const [patientProfile, setPatientProfile] = useState<PatientProfile>(EMPTY_PROFILE);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(profileKey);
      setPatientProfile(saved ? { ...EMPTY_PROFILE, ...JSON.parse(saved) } : EMPTY_PROFILE);
    } catch {
      setPatientProfile(EMPTY_PROFILE);
    }
  }, [profileKey]);

  const updateProfile = (field: keyof PatientProfile, value: string) => {
    setProfileSaved(false);
    setPatientProfile((prev) => ({ ...prev, [field]: value }));
  };

  const savePatientProfile = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(profileKey, JSON.stringify(patientProfile));
      setProfileSaved(true);
    } catch {
      setProfileSaved(false);
    }
  };

  // Combines saved profile + current form input for the AI model
  const buildCombinedHistory = () => {
    const parts = [
      patientProfile.age && `Age: ${patientProfile.age}`,
      patientProfile.gender && `Gender: ${patientProfile.gender}`,
      patientProfile.bloodGroup && `Blood Group: ${patientProfile.bloodGroup}`,
      patientProfile.weight && `Weight: ${patientProfile.weight}`,
      patientProfile.allergies && `Allergies: ${patientProfile.allergies}`,
      patientProfile.previousOperations &&
        `Previous Operations / Conditions: ${patientProfile.previousOperations}`,
      medicalHistory.trim() && `Additional Notes: ${medicalHistory.trim()}`,
    ].filter(Boolean);

    return parts.length > 0 ? parts.join(' | ') : 'None reported';
  };

  // History
  const [historyList, setHistoryList] = useState<PreVisitSessionItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      // list() returns one page at a time, so follow nextToken to get everything.
      const items: PreVisitSessionItem[] = [];
      let nextToken: string | null | undefined = undefined;
      do {
        const page: Awaited<ReturnType<typeof client.models.PreVisitSession.list>> =
          await client.models.PreVisitSession.list({ nextToken: nextToken ?? undefined });
        if (page.errors?.length) {
          throw new Error(page.errors[0]?.message || 'Failed to load history.');
        }
        items.push(...page.data);
        nextToken = page.nextToken;
      } while (nextToken);

      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setHistoryList(items);
    } catch (err) {
      console.error('Failed to load history:', err);
      setHistoryError(err instanceof Error ? err.message : 'Failed to load history.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanSymptoms = symptoms.trim();
    const cleanDuration = duration.trim();
    if (!cleanSymptoms || !cleanDuration) {
      setError('Please enter your symptoms and how long you have had them.');
      return;
    }

    setLoading(true);
    setError('');
    setSaveWarning('');
    setResult(null);

    try {
      const { data, errors } = await client.queries.generatePreVisitBrief({
        symptoms: cleanSymptoms,
        duration: cleanDuration,
        medicalHistory: buildCombinedHistory(),
      });

      if (errors?.length || !data) {
        setError(errors?.[0]?.message || 'Failed to generate pre-visit brief.');
        return;
      }

      if (data.error) {
        setError(data.error);
        return;
      }

      const validSeverity: Urgency =
        data.urgencyLevel === 'HIGH' || data.urgencyLevel === 'LOW'
          ? data.urgencyLevel
          : 'MODERATE';

      const parsedBrief: BriefResult = {
        clinicalSummary: data.clinicalSummary || '',
        suggestedQuestions: (data.suggestedQuestions || []).filter(
          (q): q is string => Boolean(q)
        ),
        recommendedSpecialty: data.recommendedSpecialty || 'General Physician',
        urgencyLevel: validSeverity,
      };

      // Show the brief immediately; saving to history must not be able to hide it.
      setResult(parsedBrief);

      try {
        const saved = await client.models.PreVisitSession.create({
          symptoms: cleanSymptoms,
          duration: cleanDuration,
          severity: validSeverity,
          aiClinicalSummary: parsedBrief.clinicalSummary,
          patientQuestions: parsedBrief.suggestedQuestions,
          recommendedSpecialty: parsedBrief.recommendedSpecialty,
          urgencyDisclaimer:
            validSeverity === 'HIGH'
              ? 'Seek immediate medical evaluation if symptoms worsen.'
              : 'Pre-consultation summary only; not a medical diagnosis.',
        });

        // create() reports failures in `errors` instead of throwing.
        if (saved.errors?.length || !saved.data) {
          setSaveWarning(
            'Your brief was generated but could not be saved to history. Please copy it if you need it.'
          );
        } else {
          await loadHistory();
        }
      } catch (saveErr) {
        console.error('Failed to save session:', saveErr);
        setSaveWarning(
          'Your brief was generated but could not be saved to history. Please copy it if you need it.'
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSession = async (id: string) => {
    if (!window.confirm('Delete this consultation from your history?')) return;
    try {
      const { errors } = await client.models.PreVisitSession.delete({ id });
      if (errors?.length) {
        setHistoryError(errors[0]?.message || 'Failed to delete session.');
        return;
      }
      if (selectedId === id) setSelectedId(null);
      setHistoryList((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      console.error('Failed to delete session:', err);
      setHistoryError('Failed to delete session.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="PreDoc AI" className="h-9 w-auto" />
            <div>
              <h1 className="font-bold text-lg text-slate-900 leading-tight">PreDoc AI</h1>
              <p className="text-xs text-slate-500">{user?.signInDetails?.loginId}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => setActiveTab('profile')} className={tabClass(activeTab === 'profile')}>
              Profile
            </button>

            <button onClick={() => setActiveTab('new')} className={tabClass(activeTab === 'new')}>
              New Brief
            </button>

            <button
              onClick={() => {
                setActiveTab('history');
                loadHistory();
              }}
              className={tabClass(activeTab === 'history')}
            >
              Patient History
              <span className="text-xs px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-800">
                {historyList.length}
              </span>
            </button>

            <button
              onClick={signOut}
              className="ml-2 px-3 py-1.5 rounded-lg text-sm text-slate-600 border border-slate-300 hover:bg-slate-100"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {activeTab === 'profile' && (
          <form
            onSubmit={savePatientProfile}
            className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-4"
          >
            <div>
              <h2 className="text-xl font-semibold">Profile</h2>
              <p className="text-xs text-slate-500">
                Optional. Saved on this device and shared with PreDoc AI for every brief.
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Age"
                value={patientProfile.age}
                onChange={(e) => updateProfile('age', e.target.value)}
                className="rounded-xl border border-slate-300 p-2.5 text-sm"
              />
              <select
                value={patientProfile.gender}
                onChange={(e) => updateProfile('gender', e.target.value)}
                className="rounded-xl border border-slate-300 p-2.5 text-sm bg-white"
              >
                <option value="">Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
              <select
                value={patientProfile.bloodGroup}
                onChange={(e) => updateProfile('bloodGroup', e.target.value)}
                className="rounded-xl border border-slate-300 p-2.5 text-sm bg-white"
              >
                <option value="">Blood Group</option>
                {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Weight"
                value={patientProfile.weight}
                onChange={(e) => updateProfile('weight', e.target.value)}
                className="rounded-xl border border-slate-300 p-2.5 text-sm"
              />
              <input
                type="text"
                placeholder="Allergies"
                value={patientProfile.allergies}
                onChange={(e) => updateProfile('allergies', e.target.value)}
                className="rounded-xl border border-slate-300 p-2.5 text-sm"
              />
              <input
                type="text"
                placeholder="Past surgeries"
                value={patientProfile.previousOperations}
                onChange={(e) => updateProfile('previousOperations', e.target.value)}
                className="rounded-xl border border-slate-300 p-2.5 text-sm"
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
              >
                Save
              </button>
              {profileSaved && <span className="text-sm text-emerald-700">Saved ✓</span>}
            </div>
          </form>
        )}

        {activeTab === 'new' && (
          <div className="space-y-6">
            <form
              onSubmit={handleGenerate}
              className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4"
            >
              <h2 className="text-xl font-semibold">Prepare Your Doctor Brief</h2>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Current Symptoms *
                </label>
                <textarea
                  required
                  rows={3}
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="e.g., Persistent dry cough, mild fever in the evenings, and fatigue..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Duration *
                  </label>
                  <input
                    required
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="e.g., 4 days"
                    className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Medical History / Allergies (Optional)
                  </label>
                  <input
                    type="text"
                    value={medicalHistory}
                    onChange={(e) => setMedicalHistory(e.target.value)}
                    placeholder="e.g., Asthma, Penicillin allergy"
                    className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50 transition"
              >
                {loading ? 'Analyzing & Saving to History...' : 'Generate & Save Pre-Visit Brief'}
              </button>
            </form>

            {error && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                {error}
              </div>
            )}

            {result && (
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <span className="text-xs uppercase tracking-wider text-slate-500">
                      Recommended Specialist
                    </span>
                    <h3 className="text-lg font-bold text-blue-700">
                      {result.recommendedSpecialty}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold border ${urgencyBadge(
                        result.urgencyLevel
                      )}`}
                    >
                      Urgency: {result.urgencyLevel}
                    </span>
                    {!saveWarning && (
                      <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                        Saved to History
                      </span>
                    )}
                  </div>
                </div>

                {result.urgencyLevel === 'HIGH' && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
                    These symptoms may need prompt attention. Seek immediate medical evaluation if
                    they worsen.
                  </div>
                )}

                {saveWarning && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                    {saveWarning}
                  </div>
                )}

                <div>
                  <h4 className="text-sm font-semibold text-slate-700 mb-1">
                    Clinical Summary for Doctor
                  </h4>
                  <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl">
                    {result.clinicalSummary}
                  </p>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-slate-700 mb-2">
                    Smart Questions to Ask Your Doctor
                  </h4>
                  <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700">
                    {result.suggestedQuestions.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                </div>

                <p className="text-xs text-slate-400">
                  Pre-consultation summary only; not a medical diagnosis.
                </p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">Your Consultation History</h2>
                <p className="text-sm text-slate-500">
                  All your past pre-visit briefs, saved to your account.
                </p>
              </div>
              <button
                onClick={loadHistory}
                className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 bg-white hover:bg-slate-50"
              >
                Refresh
              </button>
            </div>

            {historyError && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                {historyError}
              </div>
            )}

            {historyLoading ? (
              <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-500 text-sm">
                Loading your saved medical consultations...
              </div>
            ) : historyList.length === 0 ? (
              <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-3">
                <p className="text-slate-600 text-sm">No saved consultations yet.</p>
                <button
                  onClick={() => setActiveTab('new')}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium"
                >
                  Create Your First Brief
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {historyList.map((item) => {
                  const isExpanded = selectedId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
                    >
                      <div
                        onClick={() => setSelectedId(isExpanded ? null : item.id)}
                        className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">
                              {item.recommendedSpecialty || 'General Consultation'}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${urgencyBadge(
                                item.severity
                              )}`}
                            >
                              {item.severity || 'MODERATE'}
                            </span>
                          </div>
                          <p className="text-sm text-slate-600 line-clamp-1">
                            {item.symptoms} ({item.duration})
                          </p>
                          <p className="text-xs text-slate-400">
                            {new Date(item.createdAt).toLocaleString()}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSession(item.id);
                            }}
                            className="px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 rounded-lg"
                          >
                            Delete
                          </button>
                          <span className="text-xs text-blue-600 font-medium">
                            {isExpanded ? 'Hide' : 'View Brief'}
                          </span>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="px-4 pb-4 pt-2 border-t border-slate-100 bg-slate-50 space-y-3">
                          <div>
                            <h4 className="text-xs font-semibold uppercase text-slate-500 mb-1">
                              Clinical Summary
                            </h4>
                            <p className="text-sm text-slate-800">{item.aiClinicalSummary}</p>
                          </div>

                          {item.patientQuestions && item.patientQuestions.length > 0 && (
                            <div>
                              <h4 className="text-xs font-semibold uppercase text-slate-500 mb-1">
                                Doctor Questions
                              </h4>
                              <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
                                {item.patientQuestions.map((q, i) => (
                                  <li key={i}>{q}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {item.urgencyDisclaimer && (
                            <p className="text-xs text-slate-400">{item.urgencyDisclaimer}</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function PreDocApp() {
  return (
    <Authenticator components={authComponents}>
      {({ signOut, user }) => <Dashboard user={user} signOut={signOut} />}
    </Authenticator>
  );
}
