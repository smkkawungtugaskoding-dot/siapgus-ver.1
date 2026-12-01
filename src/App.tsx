import {
  Award,
  BookOpen,
  CalendarCheck,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  Settings,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AdminModule, type AdminTab } from './components/AdminModule';
import { GuruModule, type GuruTab } from './components/GuruModule';
import { LoginView } from './components/LoginView';
import { OfflineIndicator } from './components/PWAInstallSection';
import type { AppDatabase, SchoolProfile, UserSession } from './types';

const FALLBACK_SCHOOL_PROFILE: SchoolProfile = {
  namaSekolah: 'SMP Negeri 1 Nusantara',
  namaKepalaSekolah: 'Drs. H. Ahmad Fauzi, M.Pd.',
  nuptk: '196805121994031004',
  npsn: '20219876',
  akreditasi: 'A',
  kurikulum: 'Kurikulum Merdeka',
  kodePos: '60111',
  alamatSekolah: 'Jl. Pendidikan No. 45, Surabaya',
  telp: '(031) 555-0142',
  logoUrl: '/src/assets/images/default_school_logo_1796054810002.jpg',
};

export default function App() {
  const [publicSchool, setPublicSchool] = useState<SchoolProfile>(FALLBACK_SCHOOL_PROFILE);
  const [registeredCount, setRegisteredCount] = useState<number>(0);
  const [session, setSession] = useState<UserSession | null>(null);
  const [database, setDatabase] = useState<AppDatabase | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [adminTab, setAdminTab] = useState<AdminTab>('dashboard');
  const [guruTab, setGuruTab] = useState<GuruTab>('dashboard');

  const fetchPublicSchool = async () => {
    try {
      const res = await fetch('/api/public/school');
      if (res.ok) {
        const data = await res.json();
        if (data?.schoolProfile) {
          setPublicSchool(data.schoolProfile);
        }
        if (typeof data?.registeredCount === 'number') {
          setRegisteredCount(data.registeredCount);
        }
      }
    } catch {
      // Keep fallback profile
    }
  };

  useEffect(() => {
    fetchPublicSchool();
  }, []);

  const activeLogoUrl = session ? database?.schoolProfile.logoUrl : publicSchool.logoUrl;

  useEffect(() => {
    if (!activeLogoUrl) return;
    let cancelled = false;

    const applyFaviconHref = (href: string, type?: string) => {
      if (cancelled) return;
      const updateLink = (id: string, rel: string) => {
        let link = document.getElementById(id) as HTMLLinkElement | null;
        if (!link) {
          link = document.createElement('link');
          link.id = id;
          link.rel = rel;
          document.head.appendChild(link);
        }
        if (type) {
          link.type = type;
        } else {
          link.removeAttribute('type');
        }
        link.href = href;
      };
      updateLink('app-favicon', 'icon');
      updateLink('app-shortcut-favicon', 'shortcut icon');
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, size, size);
          const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight);
          const w = img.naturalWidth * scale;
          const h = img.naturalHeight * scale;
          ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
          applyFaviconHref(canvas.toDataURL('image/png'), 'image/png');
          return;
        }
      } catch {
        // Fallback below if canvas conversion fails
      }
      applyFaviconHref(`/favicon.ico?v=${Date.now()}`);
    };
    img.onerror = () => {
      applyFaviconHref(`/favicon.ico?v=${Date.now()}`);
    };
    img.src = activeLogoUrl;

    return () => {
      cancelled = true;
    };
  }, [activeLogoUrl]);

  const isWaliKelas = useMemo(() => {
    if (!session || !database || session.role !== 'guru') return false;
    return database.homeroomTeachers.some(
      (h) => h.namaGuru.toLowerCase() === session.fullName.toLowerCase()
    );
  }, [session, database]);

  const handleLoginSuccess = (newSession: UserSession, nextDb: AppDatabase) => {
    setSession(newSession);
    setDatabase(nextDb);
    setPublicSchool(nextDb.schoolProfile);
    setAdminTab('dashboard');
    setGuruTab('dashboard');
  };

  const handleLogout = async () => {
    if (session?.token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.token}` },
        });
      } catch {
        // Ignore network error during logout
      }
    }
    if (database?.schoolProfile) {
      setPublicSchool(database.schoolProfile);
    }
    setSession(null);
    setDatabase(null);
    setAdminTab('dashboard');
    setGuruTab('dashboard');
    await fetchPublicSchool();
  };

  const handleDatabaseUpdate = (nextDb: AppDatabase) => {
    setDatabase(nextDb);
    setPublicSchool(nextDb.schoolProfile);
  };

  if (!session || !database) {
    return (
      <>
        <LoginView
          schoolProfile={publicSchool}
          registeredCount={registeredCount}
          onRegistered={fetchPublicSchool}
          onLoginSuccess={handleLoginSuccess}
        />
        <OfflineIndicator />
      </>
    );
  }

  const adminNavItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'siswa', label: 'Menu Siswa', icon: GraduationCap },
    { id: 'guru', label: 'Menu Guru', icon: Users },
    { id: 'guru_mapel', label: 'Guru Mata Pelajaran', icon: BookOpen },
    { id: 'wali_kelas', label: 'Wali Kelas', icon: Award },
    { id: 'setting_profil', label: 'Setting Profil', icon: Settings },
  ];

  const guruNavItems: Array<{ id: GuruTab; label: string; icon: typeof LayoutDashboard; group?: string }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'jurnal', label: 'Jurnal Pembelajaran', icon: FileText },
    { id: 'penilaian', label: 'Rapor · Data Penilaian', icon: FileSpreadsheet },
    ...(isWaliKelas
      ? [
          { id: 'absensi' as GuruTab, label: 'Rapor · Absensi Siswa', icon: CalendarCheck },
          { id: 'cetak_absen' as GuruTab, label: 'Rapor · Cetak Absen', icon: Printer },
          { id: 'cetak_rapor' as GuruTab, label: 'Rapor · Cetak Rapor', icon: Award },
        ]
      : []),
  ];

  const activeSchool = database.schoolProfile;

  return (
    <div className="min-h-screen bg-[#F4F7F6] flex">
      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-68 bg-white border-r border-slate-200/80 flex flex-col justify-between transition-all duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:hidden'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* School Logo & Name */}
          <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={activeSchool.logoUrl}
                alt={`Logo ${activeSchool.namaSekolah}`}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-contain border border-slate-200 bg-white shrink-0 p-0.5"
              />
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-slate-900 truncate">
                  SiApgus
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {activeSchool.namaSekolah}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200 transition-colors flex items-center justify-center shrink-0"
              aria-label="Tutup atau buka sidebar"
              title="Tutup / Buka Sidebar"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>

          {/* Logged-in User Profile Card inside Sidebar */}
          <div className="px-4 py-3.5 border-b border-slate-100 bg-[#F8FBFA]">
            <p className="text-[11px] font-medium text-teal-700">
              {session.role === 'admin'
                ? 'Administrator'
                : isWaliKelas
                ? 'Guru & Wali Kelas'
                : 'Guru Mata Pelajaran'}
            </p>
            <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">
              {session.fullName}
            </p>
          </div>

          {/* Navigation Menu */}
          <nav className="p-3 space-y-1 overflow-y-auto flex-1">
            {session.role === 'admin'
              ? adminNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = adminTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setAdminTab(item.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })
              : guruNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = guruTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setGuruTab(item.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
          </nav>
        </div>

        {/* Logout Action */}
        <div className="p-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-700 hover:bg-rose-50 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar Aplikasi</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar with 3-line sidebar toggle */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-8 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Buka atau tutup sidebar"
              className="w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200 transition-colors flex items-center justify-center shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
                {activeSchool.namaSekolah}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                SiApgus · {session.role === 'admin' ? 'Mode Admin' : 'Mode Guru'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {session.role === 'admin' ? (
            <AdminModule
              activeTab={adminTab}
              session={session}
              database={database}
              onDatabaseUpdate={handleDatabaseUpdate}
            />
          ) : (
            <GuruModule
              activeTab={guruTab}
              session={session}
              database={database}
              onDatabaseUpdate={handleDatabaseUpdate}
            />
          )}
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}
