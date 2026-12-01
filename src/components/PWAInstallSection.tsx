import { CheckCircle2, Database, Download, ExternalLink, Laptop, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallSection({
  onNotify,
}: {
  onNotify?: (type: 'success' | 'error', text: string) => void;
}) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const result = await install();
      if (result === 'accepted') {
        onNotify?.('success', 'SiApgus berhasil diinstal! Seluruh database sekolah tetap aman & tersinkron.');
        return;
      }
      if (result === 'dismissed') {
        return;
      }
    }
    setShowGuideModal(true);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Instal Aplikasi (Semua Perangkat · HP & Laptop)
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Pasang SiApgus di layar utama HP (Android / iPhone) atau desktop Laptop (Windows / Mac / Chromebook) agar dapat dibuka seperti aplikasi mandiri.
          </p>
        </div>

        <div
          className={`px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap self-start flex items-center gap-1.5 ${
            isInstalled
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : isInstallable
              ? 'bg-teal-50 border-teal-200 text-teal-800'
              : 'bg-sky-50 border-sky-200 text-sky-800'
          }`}
        >
          {isInstalled ? (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>Sudah Terinstal (Mode Aplikasi)</span>
            </>
          ) : isInstallable ? (
            <>
              <Download className="w-4 h-4" />
              <span>Siap Diinstal Langsung</span>
            </>
          ) : (
            <>
              <Smartphone className="w-4 h-4" />
              <span>Tersedia untuk HP & Laptop</span>
            </>
          )}
        </div>
      </div>

      {/* Database Persistence Guarantee */}
      <div className="p-4 rounded-xl bg-[#EEF6F4] border border-teal-200/80 flex items-start gap-3">
        <Database className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
        <div className="text-xs text-teal-900 leading-relaxed space-y-1">
          <p className="font-semibold">
            Jaminan Keamanan Database Setelah Instalasi:
          </p>
          <p>
            Setelah aplikasi diinstal di HP atau Laptop, seluruh data siswa, guru, nilai rapor, jurnal, absensi, dan profil sekolah <strong>tidak akan berubah atau kembali ke awal</strong> karena aplikasi terhubung langsung ke database server dan sinkronisasi Google Spreadsheet yang sama.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {!isInstalled && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>{isIOS ? 'Install App di iPhone / iPad' : 'Install App (HP & Laptop)'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-2 whitespace-nowrap"
        >
          <Laptop className="w-4 h-4 text-slate-500" />
          <span>Panduan Instal HP & Laptop</span>
        </button>

        {isInIframe && typeof window !== 'undefined' && (
          <a
            href={window.location.href}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Buka di Tab Baru untuk Instal</span>
          </a>
        )}
      </div>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Cara Instal SiApgus di HP & Laptop
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Database sekolah tetap utuh dan otomatis tersinkron di semua perangkat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              {isInIframe && typeof window !== 'undefined' && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                  <p className="font-semibold">
                    Catatan Mode Preview:
                  </p>
                  <p>
                    Browser membatasi prompt instalasi otomatis di dalam tampilan pratinjau (iframe). Buka aplikasi di tab browser penuh agar tombol <strong>Install App</strong> memicu instalasi langsung.
                  </p>
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-700 text-white font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Halaman Penuh</span>
                  </a>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-teal-700" />
                  <span>HP Android (Google Chrome / Edge)</span>
                </p>
                <p>
                  1. Ketuk menu titik tiga (⋮) di pojok kanan atas browser Chrome.<br />
                  2. Pilih <strong>Instal aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.<br />
                  3. Konfirmasi <strong>Instal</strong> dan buka SiApgus dari layar utama HP.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-sky-700" />
                  <span>iPhone / iPad (Safari)</span>
                </p>
                <p>
                  1. Buka aplikasi ini di browser <strong>Safari</strong>.<br />
                  2. Ketuk ikon <strong>Bagikan (Share)</strong> di bilah bawah/atas Safari.<br />
                  3. Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Laptop className="w-4 h-4 text-indigo-700" />
                  <span>Laptop / PC (Chrome / Microsoft Edge)</span>
                </p>
                <p>
                  1. Klik ikon <strong>Instal (layar dengan tanda panah)</strong> di sisi kanan address bar.<br />
                  2. Atau klik menu titik tiga (⋮ / ⋯) → <strong>Simpan dan bagikan / Aplikasi</strong> → <strong>Instal SiApgus</strong>.
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg no-print">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>Mode Offline — Koneksi internet terputus.</span>
    </div>
  );
}
