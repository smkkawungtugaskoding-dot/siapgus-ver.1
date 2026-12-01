import { Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { FormEvent, useState } from 'react';
import type { AppDatabase, SchoolProfile, UserRole, UserSession } from '../types';
import { CaptchaBox } from './CaptchaBox';

interface LoginViewProps {
  schoolProfile: SchoolProfile;
  registeredCount: number;
  onRegistered: () => void;
  onLoginSuccess: (session: UserSession, database: AppDatabase) => void;
}

export function LoginView({ schoolProfile, registeredCount, onRegistered, onLoginSuccess }: LoginViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login fields — strictly initialized empty
  const [loginRole, setLoginRole] = useState<UserRole>('admin');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginCaptchaInput, setLoginCaptchaInput] = useState('');
  const [loginCaptchaCode, setLoginCaptchaCode] = useState('');
  const [loginRefreshSig, setLoginRefreshSig] = useState(0);

  // Register fields — strictly initialized empty
  const [regRole, setRegRole] = useState<UserRole>('guru');
  const [regFullName, setRegFullName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regCaptchaInput, setRegCaptchaInput] = useState('');
  const [regCaptchaCode, setRegCaptchaCode] = useState('');
  const [regRefreshSig, setRegRefreshSig] = useState(0);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const clearLoginForm = () => {
    setLoginUsername('');
    setLoginPassword('');
    setShowLoginPassword(false);
    setLoginCaptchaInput('');
    setLoginRefreshSig((n) => n + 1);
  };

  const clearRegisterForm = () => {
    setRegFullName('');
    setRegUsername('');
    setRegPassword('');
    setShowRegPassword(false);
    setRegCaptchaInput('');
    setRegRefreshSig((n) => n + 1);
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!loginUsername.trim() || !loginPassword) {
      setErrorMsg('Username dan password wajib diisi.');
      return;
    }
    if (loginCaptchaInput.trim().toUpperCase() !== loginCaptchaCode) {
      setErrorMsg('Kode Captcha tidak sesuai. Silakan periksa kembali.');
      setLoginCaptchaInput('');
      setLoginRefreshSig((n) => n + 1);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: loginRole,
          username: loginUsername.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal masuk ke sistem.');
        setLoginPassword('');
        setLoginCaptchaInput('');
        setLoginRefreshSig((n) => n + 1);
        return;
      }

      // Clear credentials immediately upon login so returning to login always shows empty fields
      clearLoginForm();
      onLoginSuccess(data.session, data.database);
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan. Coba beberapa saat lagi.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!regFullName.trim() || !regUsername.trim() || !regPassword) {
      setErrorMsg('Nama lengkap, username, dan password wajib diisi.');
      return;
    }
    if (regCaptchaInput.trim().toUpperCase() !== regCaptchaCode) {
      setErrorMsg('Kode Captcha pendaftaran tidak sesuai.');
      setRegCaptchaInput('');
      setRegRefreshSig((n) => n + 1);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: regRole,
          fullName: regFullName.trim(),
          username: regUsername.trim(),
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Pendaftaran gagal.');
        return;
      }

      clearRegisterForm();
      clearLoginForm();
      setLoginRole(regRole);
      setMode('login');
      onRegistered();
      setSuccessMsg(data.message || 'Akun berhasil didaftarkan. Silakan login dengan akun baru Anda.');
    } catch {
      setErrorMsg('Gagal menghubungi server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EEF5F3] via-[#F7F9F8] to-[#EBF1F6] flex items-center justify-center p-4 sm:p-8">
      <main className="w-full max-w-md">
        <div className="w-full bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 sm:p-8">
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-16 h-16 rounded-2xl bg-[#F4F8F7] border border-teal-200/70 p-1.5 flex items-center justify-center mb-3">
                <img
                  src={schoolProfile.logoUrl}
                  alt={`Logo ${schoolProfile.namaSekolah}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain rounded-xl"
                />
              </div>
              <h1 className="font-display text-xl font-bold text-slate-800">
                {mode === 'login' ? 'Masuk ke SiApgus' : 'Daftar Akun Baru'}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {schoolProfile.namaSekolah}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                  clearLoginForm();
                }}
                className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg('');
                  setSuccessMsg('');
                  clearRegisterForm();
                }}
                className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daftar Baru
              </button>
            </div>

              {mode === 'login' && registeredCount === 0 && !successMsg && (
                <div className="mb-4 px-4 py-3 rounded-xl bg-[#EEF6F4] border border-teal-200 text-xs text-teal-900 space-y-2">
                  <p className="font-medium">
                    Belum ada akun terdaftar di sistem. Silakan buat Username dan Password Admin atau Guru terlebih dahulu melalui menu Daftar Baru.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setErrorMsg('');
                      clearRegisterForm();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-medium"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Buat Akun Pertama (Daftar Baru)</span>
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="mb-4 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {errorMsg}
                </div>
              )}

              {successMsg && (
                <div className="mb-4 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
                  {successMsg}
                </div>
              )}

              {mode === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="space-y-4" autoComplete="off">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Peran Pengguna (Role)
                    </label>
                    <select
                      value={loginRole}
                      onChange={(e) => setLoginRole(e.target.value as UserRole)}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                    >
                      <option value="admin">Admin Sekolah</option>
                      <option value="guru">Guru / Wali Kelas</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Username
                    </label>
                    <input
                      type="text"
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder="Masukkan username terdaftar"
                      autoComplete="off"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showLoginPassword ? 'text' : 'password'}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Masukkan password"
                        autoComplete="new-password"
                        className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={showLoginPassword ? 'Sembunyikan password' : 'Lihat password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center"
                      >
                        {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <CaptchaBox
                    value={loginCaptchaInput}
                    onChange={setLoginCaptchaInput}
                    onCodeChange={setLoginCaptchaCode}
                    refreshSignal={loginRefreshSig}
                  />

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-medium text-sm transition-colors flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{loading ? 'Memproses...' : 'Masuk Aplikasi'}</span>
                  </button>

                  <div className="pt-2 text-center text-xs text-slate-500">
                    Belum punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setErrorMsg('');
                        setSuccessMsg('');
                        clearRegisterForm();
                      }}
                      className="font-semibold text-teal-700 hover:underline"
                    >
                      Daftar Baru
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="space-y-4" autoComplete="off">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Daftar Sebagai (Role)
                    </label>
                    <select
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as UserRole)}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                    >
                      <option value="admin">Admin Sekolah</option>
                      <option value="guru">Guru / Wali Kelas</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Nama Lengkap {regRole === 'guru' ? '(Sesuai Data Guru / Gelar)' : ''}
                    </label>
                    <input
                      type="text"
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder={regRole === 'guru' ? 'Contoh: Siti Rahayu, S.Pd.' : 'Contoh: Operator Sekolah'}
                      autoComplete="off"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Username Baru
                    </label>
                    <input
                      type="text"
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="Huruf kecil/angka, min. 3 karakter"
                      autoComplete="off"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Password Baru
                    </label>
                    <div className="relative">
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 4 karakter"
                        autoComplete="new-password"
                        className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((prev) => !prev)}
                        aria-label={showRegPassword ? 'Sembunyikan password' : 'Lihat password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center"
                      >
                        {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <CaptchaBox
                    value={regCaptchaInput}
                    onChange={setRegCaptchaInput}
                    onCodeChange={setRegCaptchaCode}
                    refreshSignal={regRefreshSig}
                  />

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-medium text-sm transition-colors flex items-center justify-center gap-2"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{loading ? 'Menyimpan...' : 'Simpan Pendaftaran'}</span>
                  </button>

                  <div className="pt-2 text-center text-xs text-slate-500">
                    Sudah punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorMsg('');
                        clearLoginForm();
                      }}
                      className="font-semibold text-teal-700 hover:underline"
                    >
                      Kembali ke Login
                    </button>
                  </div>
                </form>
              )}
        </div>
      </main>
    </div>
  );
}
