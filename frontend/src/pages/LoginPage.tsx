import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, User as UserIcon, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { api } from '../api/client';

interface CaptchaInfo {
  captchaId: string;
  question: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const { branding } = useBranding();
  const navigate = useNavigate();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [captcha, setCaptcha] = useState<CaptchaInfo | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const loadCaptcha = async () => {
    try {
      const res = await api.get('/auth/captcha');
      setCaptcha(res.data);
      setCaptchaAnswer('');
    } catch {
      setCaptcha(null);
    }
  };

  useEffect(() => {
    loadCaptcha();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!captcha) {
      setError('Captcha belum dimuat. Muat ulang halaman.');
      return;
    }
    setLoading(true);
    try {
      await login(username, password, captcha.captchaId, captchaAnswer);
      navigate('/welcome');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Gagal login. Periksa username dan password Anda.');
      await loadCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-orange-50 via-white to-slate-100 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
        <div className="mb-6 text-center">
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              alt={branding.organizationName}
              className="mx-auto mb-3 h-16 max-w-[180px] object-contain"
            />
          ) : (
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-600 text-2xl font-bold text-white shadow-md">
              {(branding.shortName || 'LZ').slice(0, 2).toUpperCase()}
            </div>
          )}
          <h1 className="text-2xl font-bold text-slate-900">{branding.shortName || branding.organizationName}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {branding.tagline || 'Sistem Manajemen Donasi, CRM & Rekonsiliasi Bank'}
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Username / Email</label>
            <div className="relative">
              <UserIcon className="absolute left-3.5 top-3 h-4.5 w-4.5 text-slate-400" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-100"
                placeholder="admin"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4.5 w-4.5 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-100"
                placeholder="••••••••"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Captcha</label>
            <div className="flex items-center gap-3">
              <div className="flex h-10 min-w-[120px] items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-4 text-sm font-semibold text-slate-800">
                {captcha ? captcha.question : 'Memuat...'}
              </div>
              <button
                type="button"
                onClick={loadCaptcha}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 text-slate-500 hover:bg-slate-50"
                title="Muat ulang captcha"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
              <input
                type="text"
                required
                value={captchaAnswer}
                onChange={(e) => setCaptchaAnswer(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 px-4 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-100"
                placeholder="Jawaban"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-orange-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-50 transition-colors"
          >
            {loading ? 'Memproses...' : 'Masuk ke Sistem'}
          </button>
        </form>

      </div>
    </div>
  );
}
