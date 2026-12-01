import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';

interface CaptchaBoxProps {
  value: string;
  onChange: (val: string) => void;
  onCodeChange: (code: string) => void;
  refreshSignal?: number;
}

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCaptchaCode(): string {
  let out = '';
  for (let i = 0; i < 5; i += 1) {
    out += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return out;
}

export function CaptchaBox({ value, onChange, onCodeChange, refreshSignal }: CaptchaBoxProps) {
  const [code, setCode] = useState<string>(() => generateCaptchaCode());

  useEffect(() => {
    onCodeChange(code);
  }, [code, onCodeChange]);

  useEffect(() => {
    if (refreshSignal && refreshSignal > 0) {
      const next = generateCaptchaCode();
      setCode(next);
      onCodeChange(next);
    }
  }, [refreshSignal, onCodeChange]);

  const handleRefresh = () => {
    const next = generateCaptchaCode();
    setCode(next);
    onCodeChange(next);
    onChange('');
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-slate-600">
        Verifikasi Keamanan (Captcha)
      </label>
      <div className="flex items-center gap-2.5">
        <div
          className="relative flex-1 h-11 rounded-xl border border-teal-200/80 bg-gradient-to-r from-[#EEF6F4] via-[#F5F7FA] to-[#EEF2F6] flex items-center justify-center overflow-hidden select-none"
          aria-label="Kode Captcha"
        >
          <svg
            className="w-full h-full"
            viewBox="0 0 180 44"
            preserveAspectRatio="none"
          >
            <line x1="8" y1="12" x2="172" y2="34" stroke="#94A3B8" strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />
            <line x1="12" y1="36" x2="165" y2="10" stroke="#14B8A6" strokeWidth="1" opacity="0.45" />
            <path d="M 10 24 Q 60 8 110 26 T 170 20" fill="none" stroke="#64748B" strokeWidth="0.9" opacity="0.4" />
            {code.split('').map((ch, idx) => {
              const x = 24 + idx * 31;
              const y = 28 + (idx % 2 === 0 ? -2 : 3);
              const rot = idx % 2 === 0 ? -8 : 7;
              return (
                <text
                  key={`${ch}-${idx}`}
                  x={x}
                  y={y}
                  transform={`rotate(${rot} ${x} ${y})`}
                  fill="#0F4C5C"
                  fontSize="21"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="2"
                >
                  {ch}
                </text>
              );
            })}
          </svg>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          title="Muat ulang Captcha"
          className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-teal-700 hover:border-teal-300 transition-colors flex items-center justify-center focus-visible:outline-2 focus-visible:outline-teal-600"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        placeholder="Ketik 5 karakter di atas"
        maxLength={5}
        autoComplete="off"
        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-mono tracking-widest text-slate-800 placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
      />
    </div>
  );
}
