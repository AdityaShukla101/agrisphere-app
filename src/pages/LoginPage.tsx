import { useState } from 'react';
import { Leaf, ArrowRight, ShieldCheck, Activity, Droplets, Cpu } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';

interface LoginPageProps {
  onSuccess: () => void;
}

export function LoginPage({ onSuccess }: LoginPageProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');

  const handleGoogleAuth = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onSuccess();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to complete sign-in. Please allow popups and try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#f6f7f5]">
      {/* Left editorial photography column */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 overflow-hidden bg-forest-950">
        <img
          src="/src/assets/images/agrisphere_login_hero_1797749468306.jpg"
          alt="Sunlit modern agricultural greenhouse with heirloom tomatoes and greens"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/90 via-forest-950/35 to-forest-950/10" />
        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm border border-white/20">
              <Leaf className="h-5 w-5 text-white" />
            </span>
            <span className="font-display text-xl font-bold tracking-tight">
              AgriSphere
            </span>
          </div>

          <div className="max-w-xl space-y-6">
            <h1 className="font-display text-4xl xl:text-5xl font-bold leading-tight tracking-tight text-white">
              Precision monitoring for growers who rely on real field evidence.
            </h1>
            <p className="text-base text-white/85 leading-relaxed">
              Manage greenhouse bays, open fields, soil probes, smart irrigation limits,
              and ESP32 sensor fleets from one calm operational workspace.
            </p>
            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/20 text-sm">
              <div className="space-y-1">
                <Activity className="h-4 w-4 text-emerald-300" />
                <div className="font-medium">8 Core Metrics</div>
                <div className="text-xs text-white/70">Air, soil & light telemetry</div>
              </div>
              <div className="space-y-1">
                <Droplets className="h-4 w-4 text-emerald-300" />
                <div className="font-medium">Safe Irrigation</div>
                <div className="text-xs text-white/70">Tank lockouts & shutoffs</div>
              </div>
              <div className="space-y-1">
                <Cpu className="h-4 w-4 text-emerald-300" />
                <div className="font-medium">ESP32 Ready</div>
                <div className="text-xs text-white/70">HTTP & MQTT adapter</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right auth column */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-12 sm:px-12 bg-white">
        <div className="w-full max-w-md mx-auto space-y-8">
          <div className="flex lg:hidden items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-800 text-white">
              <Leaf className="h-5 w-5" />
            </span>
            <span className="font-display text-xl font-bold text-forest-950">
              AgriSphere
            </span>
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-3xl font-bold tracking-tight text-forest-950">
              {mode === 'login' ? 'Sign in to AgriSphere' : 'Create your farm account'}
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              {mode === 'login'
                ? 'Access your authorized farms, connected devices, historical sensor records, and irrigation schedules.'
                : 'New accounts are automatically provisioned with isolated cloud storage and clearly labeled simulated demonstration farms.'}
            </p>
          </div>

          <div className="flex p-1 bg-stone-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                mode === 'login'
                  ? 'bg-white text-forest-950 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                mode === 'register'
                  ? 'bg-white text-forest-950 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Create account
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-lg bg-forest-800 text-white text-sm font-semibold hover:bg-forest-900 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-forest-700"
            >
              <span>
                {loading
                  ? 'Connecting...'
                  : mode === 'login'
                    ? 'Continue with Google'
                    : 'Register with Google'}
              </span>
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>

            <div className="rounded-lg border border-[#e3e8e3] bg-[#fafbfa] px-4 py-3.5 text-xs text-stone-600 leading-relaxed flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-forest-700 shrink-0 mt-0.5" />
              <span>
                Your farms, devices, and readings are scoped strictly to your signed-in account.
                Initial demonstration readings are clearly marked as simulated and never trigger physical pumps.
              </span>
            </div>
          </div>

          <p className="text-xs text-stone-500">
            Authentication uses Google sign-in. For ESP32 hardware nodes, dedicated per-device API keys are generated inside Connected Devices.
          </p>
        </div>
      </div>
    </div>
  );
}
