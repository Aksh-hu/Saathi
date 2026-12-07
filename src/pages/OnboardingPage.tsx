import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Lock, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { SaathiWordmark } from '../components/SaathiLogo';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Course, University } from '../types';

const SUGGESTED_INTERESTS = [
  'spatial-memory',
  'exhibition-design',
  'sensory-narrative',
  'acoustic-storytelling',
  'participatory-spaces',
  'oral-history',
  'lighting-choreography',
  'speculative-design',
];

export const OnboardingPage: React.FC = () => {
  const { user, refreshMe, pushToast } = useApp();
  const navigate = useNavigate();

  const [universities, setUniversities] = useState<University[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedUni, setSelectedUni] = useState('uni_csm');
  const [selectedCourses, setSelectedCourses] = useState<string[]>(['course_narrative']);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(['spatial-memory', 'exhibition-design']);
  const [bio, setBio] = useState(user?.bio || '');
  const [privacyConfirmed, setPrivacyConfirmed] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ universities: University[]; courses: Course[] }>('/api/catalog/universities-courses')
      .then((d) => {
        setUniversities(d.universities || []);
        setCourses(d.courses || []);
      })
      .catch(() => {});
  }, []);

  const toggleCourse = (id: string) => {
    setSelectedCourses((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const toggleInterest = (tag: string) => {
    setSelectedInterests((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!privacyConfirmed) return;
    setSaving(true);
    try {
      await apiFetch('/api/onboarding/complete', {
        method: 'POST',
        body: JSON.stringify({
          universityId: selectedUni,
          courseIds: selectedCourses,
          interests: selectedInterests,
          bio,
        }),
      });
      await refreshMe();
      pushToast({ title: 'Welcome to Saathi', description: 'Your courses and private workspace are ready.', tone: 'success' });
      navigate('/app');
    } catch (err: any) {
      pushToast({ title: 'Onboarding error', description: err.message, tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0E1117] py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="mb-8 flex items-center justify-between">
          <SaathiWordmark size="md" />
          <span className="text-[13px] font-mono text-[#697386] dark:text-[#94A3B8]">
            @{user?.student_id}
          </span>
        </div>

        <form
          onSubmit={handleFinish}
          className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-7 space-y-7"
        >
          <div>
            <h1 className="text-[24px] font-bold">Set up your studio profile</h1>
            <p className="mt-1 text-[14px] text-[#697386] dark:text-[#94A3B8]">
              Join your university courses, pick optional research themes, and review how Saathi protects private exploration.
            </p>
          </div>

          {/* 1. University */}
          <div>
            <label className="block text-[13px] font-semibold mb-2">1. University</label>
            <select
              value={selectedUni}
              onChange={(e) => setSelectedUni(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
            >
              {universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} — {u.location}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Courses */}
          <div>
            <label className="block text-[13px] font-semibold mb-2">2. Join Courses</label>
            <div className="space-y-2.5">
              {courses.map((c) => {
                const active = selectedCourses.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCourse(c.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                      active
                        ? 'bg-[#F1EEFF]/70 dark:bg-[#221D3D] border-[#665CE6]'
                        : 'bg-[#F8F9FB] dark:bg-[#1E2536] border-[#E9ECF1] dark:border-[#262F42]'
                    }`}
                  >
                    <div>
                      <div className="text-[14px] font-semibold">
                        <span className="font-mono text-[12px] text-[#665CE6] dark:text-[#A59DFF] mr-2">{c.code}</span>
                        {c.title}
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#697386] dark:text-[#94A3B8] line-clamp-2">
                        {c.description}
                      </p>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                        active ? 'bg-[#665CE6] text-white' : 'border border-[#CBD5E1] dark:border-[#475569]'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Optional Interests & Bio */}
          <div className="space-y-4">
            <div>
              <label className="block text-[13px] font-semibold mb-2">3. Research Interests (optional)</label>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_INTERESTS.map((tag) => {
                  const active = selectedInterests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors ${
                        active
                          ? 'bg-[#665CE6] text-white'
                          : 'bg-[#F0F4F9] dark:bg-[#1E2536] text-[#697386] dark:text-[#94A3B8] hover:text-[#202536]'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-semibold mb-1.5">Short Research Bio (optional)</label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="What questions are you exploring this term?"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
              />
            </div>
          </div>

          {/* 4. Privacy & Sharing Contract */}
          <div className="p-4 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] space-y-2.5">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#202536] dark:text-[#F1F5F9]">
              <ShieldCheck className="w-4 h-4 text-[#665CE6]" />
              <span>How privacy works in Saathi</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12.5px] text-[#697386] dark:text-[#94A3B8]">
              <div className="flex items-start gap-2">
                <Lock className="w-3.5 h-3.5 text-[#665CE6] shrink-0 mt-0.5" />
                <span>My Space chats and My Box items remain strictly private unless you explicitly publish them.</span>
              </div>
              <div className="flex items-start gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#0EA5E9] shrink-0 mt-0.5" />
                <span>Smart classmate matches inspect published Class Canvas posts only.</span>
              </div>
              <div className="flex items-start gap-2">
                <Users className="w-3.5 h-3.5 text-[#EC4899] shrink-0 mt-0.5" />
                <span>Shared Boxes are invite-only and never auto-import private conversations.</span>
              </div>
            </div>
            <label className="flex items-center gap-2.5 pt-2 text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={privacyConfirmed}
                onChange={(e) => setPrivacyConfirmed(e.target.checked)}
                className="rounded border-[#CBD5E1] text-[#665CE6]"
              />
              <span>I understand that my private chats stay private until I choose to share them.</span>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !privacyConfirmed}
              className="px-6 py-2.5 rounded-xl bg-[#665CE6] text-white text-[14px] font-medium hover:bg-[#554BD4] disabled:opacity-50 transition-colors"
            >
              {saving ? 'Entering Saathi…' : 'Enter Saathi Workspace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
