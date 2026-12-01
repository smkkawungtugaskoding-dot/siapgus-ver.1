import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface ToastNotice {
  id: number;
  type: 'success' | 'error';
  text: string;
  durationMs?: number;
}

interface ToastNotificationProps {
  notice: ToastNotice | null;
  onClose: () => void;
}

export function ToastNotification({ notice, onClose }: ToastNotificationProps) {
  const durationSec = (notice?.durationMs ?? 3000) / 1000;

  return (
    <div
      aria-live="polite"
      className="fixed top-5 right-5 z-50 pointer-events-none max-w-sm w-[calc(100vw-2.5rem)] no-print"
    >
      <AnimatePresence mode="wait">
        {notice && (
          <motion.div
            key={notice.id}
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            role="status"
            className={`pointer-events-auto relative overflow-hidden rounded-2xl border shadow-lg backdrop-blur-sm ${
              notice.type === 'success'
                ? 'bg-white/95 border-emerald-200 text-slate-800'
                : 'bg-white/95 border-rose-200 text-slate-800'
            }`}
          >
            <div className="flex items-start gap-3 p-4 pr-3">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  notice.type === 'success'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-rose-50 text-rose-600'
                }`}
              >
                {notice.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <AlertCircle className="w-5 h-5" />
                )}
              </div>

              <div className="flex-1 min-w-0 pt-0.5">
                <p
                  className={`text-xs font-bold ${
                    notice.type === 'success' ? 'text-emerald-800' : 'text-rose-800'
                  }`}
                >
                  {notice.type === 'success' ? 'Berhasil' : 'Peringatan'}
                </p>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed break-words">
                  {notice.text}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup notifikasi"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <motion.div
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: durationSec, ease: 'linear' }}
              className={`h-1 origin-left ${
                notice.type === 'success' ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
