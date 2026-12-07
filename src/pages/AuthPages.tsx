import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound, RefreshCw, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { SaathiWordmark } from '../components/SaathiLogo';
import { apiFetch, getInitials, setAuthToken } from '../lib/api';
import { useApp } from '../context/AppContext';

interface DemoAccount {
  id: string;
  student_id: string;
  display_name: string;
  role: 'student' | 'staff';
  bio: string;
  avatar_color: string;
}

function generateRandomPasscode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `saathi-${num}`;
}

export const LoginPage: React.FC = () => {
  const { refreshMe, pushToast } = useApp();
  const navigate = useNavigate();

  const [studentId, setStudentId] = useState('aksh');
  const [passcode, setPasscode] = useState(() => generateRandomPasscode());
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    apiFetch<{ accounts: DemoAccount[] }>('/api/auth/demo-accounts')
      .then((d) => setDemoAccounts(d.accounts || []))
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: any; token?: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ studentId, passcode }),
      });
      if (res.token) setAuthToken(res.token);
      const authed = await refreshMe();
      if (!authed) throw new Error('Could not load session. Please try again.');
      pushToast({ title: `Welcome, ${authed.display_name}!`, tone: 'success' });
      navigate(authed.onboarding_completed ? '/app' : '/onboarding');
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (sid: string) => {
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: any; token?: string }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ studentId: sid }),
      });
      if (res.token) setAuthToken(res.token);
      const authed = await refreshMe();
      if (!authed) throw new Error('Could not load studio profile.');
      pushToast({ title: `Signed in as ${authed.display_name} (@${authed.student_id})`, tone: 'success' });
      navigate('/app');
    } catch (err: any) {
      setError(err.message || 'Demo login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0E1117] flex flex-col justify-center py-12 px-4">
      <div className="max-w-4xl w-full mx-auto">
        <div className="mb-8 flex items-center justify-between">
          <Link to="/">
            <SaathiWordmark size="md" showTagline />
          </Link>
          <Link
            to="/signup"
            className="text-[13.5px] font-medium text-[#665CE6] dark:text-[#A59DFF] hover:underline"
          >
            Create Student ID
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Prototype Student ID Sign In — all fields shown, zero password barrier */}
          <div className="lg:col-span-5 bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6">
            <h1 className="text-[20px] font-bold">Sign in with Student ID</h1>
            <p className="mt-1 text-[13.5px] text-[#697386] dark:text-[#94A3B8]">
              Prototype access: enter any name or Student ID with a random passcode — or simply click Sign In to jump right in as Aksh.
            </p>

            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label className="block text-[12.5px] font-medium text-[#697386] dark:text-[#94A3B8] mb-1.5">
                  Name or Student ID
                </label>
                <input
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="e.g. aksh (or leave blank for Aksh)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px] focus:outline-none focus:border-[#665CE6]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[12.5px] font-medium text-[#697386] dark:text-[#94A3B8]">
                    Passcode (optional in prototype)
                  </label>
                  <button
                    type="button"
                    onClick={() => setPasscode(generateRandomPasscode())}
                    className="inline-flex items-center gap-1 text-[12px] text-[#665CE6] dark:text-[#A59DFF] hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Random</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Any passcode or leave blank"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px] font-mono focus:outline-none focus:border-[#665CE6]"
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-[#FFF0F6] dark:bg-[#331928] text-[#DC2626] dark:text-[#FCA5A5] text-[13px]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#665CE6] text-white text-[14px] font-medium hover:bg-[#554BD4] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
              >
                <span>{submitting ? 'Signing in…' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-[#E9ECF1] dark:border-[#262F42] flex items-center justify-between text-[13px] text-[#697386] dark:text-[#94A3B8]">
              <span>
                New classmate?{' '}
                <Link to="/signup" className="font-medium text-[#665CE6] dark:text-[#A59DFF] hover:underline">
                  Create profile
                </Link>
              </span>
              <Link
                to="/forgot-password"
                className="text-[12px] text-[#697386] dark:text-[#94A3B8] hover:text-[#665CE6]"
              >
                Reset passcode
              </Link>
            </div>
          </div>

          {/* Instant Narrative Environments Studio Demo Accounts */}
          <div className="lg:col-span-7 bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6">
            <div className="flex items-center gap-2 text-[#665CE6] dark:text-[#A59DFF] text-[12.5px] font-semibold">
              <Users className="w-4 h-4" />
              <span>Narrative Environments Studio · Instant Multi-User Entry</span>
            </div>
            <h2 className="mt-1.5 text-[18px] font-bold">Try the live Aksh → Alex journey or test with two users</h2>
            <p className="mt-1 text-[13px] text-[#697386] dark:text-[#94A3B8]">
              Open two browsers or incognito tabs, sign in as <strong>Aksh</strong> in one and <strong>Alex</strong> in another, and watch real-time Shared Box chat, cursors, whiteboard cards, and @mentions sync live.
            </p>

            <div className="mt-4 space-y-2.5">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin(acc.student_id)}
                  className="w-full flex items-center gap-3 p-3 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] hover:border-[#665CE6]/50 text-left transition-colors"
                >
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
                    style={{ backgroundColor: acc.avatar_color }}
                  >
                    {getInitials(acc.display_name)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold truncate">{acc.display_name}</span>
                      <span className="text-[12px] font-mono text-[#697386] dark:text-[#94A3B8]">
                        @{acc.student_id}
                      </span>
                      <span className="text-[11.5px] text-[#665CE6] dark:text-[#A59DFF]">
                        · {acc.role === 'staff' ? 'Course Staff' : 'Student'}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#697386] dark:text-[#94A3B8] truncate">{acc.bio}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#969EAB] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SignupPage: React.FC = () => {
  const { refreshMe } = useApp();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [passcode, setPasscode] = useState(() => generateRandomPasscode());
  const [role, setRole] = useState<'student' | 'staff'>('student');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: any; token?: string }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ studentId, displayName, passcode, role }),
      });
      if (res.token) setAuthToken(res.token);
      const authed = await refreshMe();
      if (!authed) throw new Error('Could not start session.');
      navigate(authed.onboarding_completed ? '/app' : '/onboarding');
    } catch (err: any) {
      setError(err.message || 'Could not create Student ID.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0E1117] flex flex-col justify-center py-12 px-4">
      <div className="max-w-md w-full mx-auto">
        <div className="mb-8 flex justify-center">
          <Link to="/">
            <SaathiWordmark size="md" showTagline />
          </Link>
        </div>

        <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6">
          <div className="flex items-center gap-2 text-[#665CE6] dark:text-[#A59DFF] text-[12.5px] font-semibold">
            <UserPlus className="w-4 h-4" />
            <span>Create your Saathi identity</span>
          </div>
          <h1 className="mt-1 text-[21px] font-bold">Make your Student ID</h1>
          <p className="mt-1 text-[13.5px] text-[#697386] dark:text-[#94A3B8]">
            Enter a name and handle (a random passcode is ready for you) to jump in and collaborate right away.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-[12.5px] font-medium text-[#697386] dark:text-[#94A3B8] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => {
                  const val = e.target.value;
                  setDisplayName(val);
                  if (!studentId) {
                    const suggested = val
                      .trim()
                      .toLowerCase()
                      .replace(/\s+/g, '.')
                      .replace(/[^a-z0-9._-]/g, '')
                      .slice(0, 20);
                    if (suggested.length >= 2) setStudentId(suggested);
                  }
                }}
                placeholder="e.g. Aksh"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px] focus:outline-none focus:border-[#665CE6]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#697386] dark:text-[#94A3B8] mb-1.5">
                Student ID (used for sign-in and @mentions)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-[#969EAB] font-mono text-[14px]">@</span>
                <input
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                  placeholder="aksh"
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px] font-mono focus:outline-none focus:border-[#665CE6]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[12.5px] font-medium text-[#697386] dark:text-[#94A3B8]">
                  Random Passcode (optional)
                </label>
                <button
                  type="button"
                  onClick={() => setPasscode(generateRandomPasscode())}
                  className="inline-flex items-center gap-1 text-[12px] text-[#665CE6] dark:text-[#A59DFF] hover:underline"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>New random</span>
                </button>
              </div>
              <input
                type="text"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Auto-generated if left blank"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px] font-mono focus:outline-none focus:border-[#665CE6]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#697386] dark:text-[#94A3B8] mb-1.5">
                Role
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F0F4F9] dark:bg-[#1E2536]">
                {(['student', 'staff'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`py-2 rounded-lg text-[13px] font-medium transition-colors ${
                      role === r
                        ? 'bg-white dark:bg-[#161B26] text-[#202536] dark:text-[#F1F5F9] shadow-sm'
                        : 'text-[#697386] dark:text-[#94A3B8]'
                    }`}
                  >
                    {r === 'student' ? 'Student' : 'Course Staff'}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-[#FFF0F6] dark:bg-[#331928] text-[#DC2626] dark:text-[#FCA5A5] text-[13px]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-[#665CE6] text-white text-[14px] font-medium hover:bg-[#554BD4] disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Creating profile…' : 'Continue to Onboarding'}
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-[#E9ECF1] dark:border-[#262F42] flex items-center justify-between text-[13px] text-[#697386] dark:text-[#94A3B8]">
            <span>Already have a Student ID?</span>
            <Link to="/login" className="font-medium text-[#665CE6] dark:text-[#A59DFF] hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [studentId, setStudentId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [newPasscode, setNewPasscode] = useState(() => generateRandomPasscode());
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-passcode', {
        method: 'POST',
        body: JSON.stringify({ studentId, displayName, newPasscode }),
      });
      setSuccess(res.message);
      window.setTimeout(() => navigate('/login'), 1400);
    } catch (err: any) {
      setError(err.message || 'Could not reset passcode.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0E1117] flex flex-col justify-center py-12 px-4">
      <div className="max-w-md w-full mx-auto">
        <div className="mb-8 flex justify-center">
          <Link to="/">
            <SaathiWordmark size="md" />
          </Link>
        </div>

        <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6">
          <div className="flex items-center gap-2 text-[#665CE6] text-[12.5px] font-semibold">
            <KeyRound className="w-4 h-4" />
            <span>Passcode Recovery</span>
          </div>
          <h1 className="mt-1 text-[20px] font-bold">Reset your passcode</h1>
          <p className="mt-1 text-[13.5px] text-[#697386] dark:text-[#94A3B8]">
            Verify your Student ID and registered display name to set a new passcode.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-[12.5px] font-medium text-[#697386] mb-1">Student ID</label>
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="e.g. aksh"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-medium text-[#697386] mb-1">Registered Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Aksh"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-medium text-[#697386] mb-1">New Passcode</label>
              <input
                type="text"
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px] font-mono"
              />
            </div>

            {error && <div className="p-3 rounded-xl bg-[#FFF0F6] text-[#DC2626] text-[13px]">{error}</div>}
            {success && (
              <div className="p-3 rounded-xl bg-[#EAF9F8] text-[#0F766E] text-[13px] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                <span>{success}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-[#665CE6] text-white text-[14px] font-medium hover:bg-[#554BD4]"
            >
              {submitting ? 'Updating…' : 'Update Passcode'}
            </button>
          </form>

          <div className="mt-4 text-center">
            <Link to="/login" className="text-[13px] text-[#697386] hover:text-[#202536]">
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
