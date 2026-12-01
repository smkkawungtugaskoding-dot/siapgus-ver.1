import type { AppDatabase, UserSession } from '../types';

interface DashboardOverviewProps {
  session: UserSession;
  database: AppDatabase;
  onNavigate?: (tab: string) => void;
}

const SOFT_BOX_STYLES = [
  'bg-[#E8F4F1] border-[#CBE5DF] text-teal-950',
  'bg-[#EEF2FB] border-[#D5DFF5] text-indigo-950',
  'bg-[#FDF3E7] border-[#F6DFC2] text-amber-950',
  'bg-[#F4EEF9] border-[#E3D4F1] text-purple-950',
  'bg-[#EAF6EC] border-[#CAE7CF] text-emerald-950',
  'bg-[#FDF0F3] border-[#F6D5DF] text-rose-950',
];

export function DashboardOverview({ session, database }: DashboardOverviewProps) {
  const loginDate = new Date(session.loginAt);
  const formattedLogin = loginDate.toLocaleString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const totalSiswa = database.students.length;
  const totalLaki = database.students.filter((s) => s.jenisKelamin === 'Laki-laki').length;
  const totalPerempuan = database.students.filter((s) => s.jenisKelamin === 'Perempuan').length;
  const totalGuru = database.teachers.length;

  const kelas7 = database.students.filter((s) => s.tingkat === '7').length;
  const kelas8 = database.students.filter((s) => s.tingkat === '8').length;
  const kelas9 = database.students.filter((s) => s.tingkat === '9').length;

  const uniqueClassesWithStudents = Array.from(
    new Set(database.students.map((s) => s.kelas))
  ).sort();

  const classDistribution = database.classes.map((cls) => {
    const count = database.students.filter((s) => s.kelas === cls.kodeKelas).length;
    return {
      kode: cls.kodeKelas,
      count,
    };
  });

  const maxClassCount = Math.max(1, ...classDistribution.map((c) => c.count));

  const summaryBoxes = [
    {
      label: 'Total Data Siswa',
      value: totalSiswa,
      detail: `${totalLaki} Laki-laki · ${totalPerempuan} Perempuan`,
    },
    {
      label: 'Kelas Terdata',
      value: database.classes.length,
      detail: `${uniqueClassesWithStudents.length} rombel aktif terisi siswa`,
    },
    {
      label: 'Siswa Kelas 7',
      value: kelas7,
      detail: 'Rombel 7A · 7B · 7C · 7D',
    },
    {
      label: 'Siswa Kelas 8',
      value: kelas8,
      detail: 'Rombel 8A · 8B · 8C · 8D',
    },
    {
      label: 'Siswa Kelas 9',
      value: kelas9,
      detail: 'Rombel 9A · 9B · 9C · 9D',
    },
    {
      label: 'Total Data Guru',
      value: totalGuru,
      detail: `${database.homeroomTeachers.length} Wali Kelas terdaftar`,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Greeting & Application Description */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-medium text-teal-700">
              {session.role === 'admin' ? 'Panel Administrator Sekolah' : 'Panel Pendidik & Wali Kelas'} · Waktu Login: {formattedLogin} WIB
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
              Hi, {session.fullName}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Selamat datang di <strong className="font-semibold text-slate-800">SiApgus (Sistem Aplikasi Guru Sekolah)</strong> untuk {database.schoolProfile.namaSekolah}. Aplikasi ini mengintegrasikan pendataan siswa dan guru, pembagian tugas guru mata pelajaran serta wali kelas, jurnal pembelajaran harian, presensi kelas, hingga pengolahan nilai dan pencetakan rapor online secara otomatis dan terpusat.
            </p>
          </div>
          <div className="shrink-0 bg-[#F4F8F7] border border-teal-200/60 rounded-xl px-4 py-3 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">{database.schoolProfile.namaSekolah}</div>
            <div>NPSN: <span className="font-mono">{database.schoolProfile.npsn}</span> · Akreditasi {database.schoolProfile.akreditasi}</div>
            <div>Kurikulum: {database.schoolProfile.kurikulum}</div>
          </div>
        </div>
      </section>

      {/* Soft Varied-Color Summary Boxes */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold text-slate-800">
            Ringkasan Data Siswa & Kelas
          </h2>
          <span className="text-xs text-slate-500">
            Tersinkron otomatis dengan Menu Siswa
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {summaryBoxes.map((box, idx) => (
            <div
              key={box.label}
              className={`rounded-2xl border p-5 transition-transform duration-150 hover:-translate-y-0.5 ${
                SOFT_BOX_STYLES[idx % SOFT_BOX_STYLES.length]
              }`}
            >
              <p className="text-xs font-medium opacity-75">{box.label}</p>
              <p className="font-display text-3xl font-bold tabular-nums mt-2 mb-1">
                {box.value}
              </p>
              <p className="text-xs opacity-80">{box.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Statistical Charts (Students per Class & Gender) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-800">
                Statistik Jumlah Siswa per Kelas & Rombel
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Distribusi siswa aktif pada seluruh kelas 7, 8, dan 9 (Rombel A–D)
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              Total: {totalSiswa} Siswa
            </span>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-12 gap-3 pt-2 items-end h-52">
            {classDistribution.map((item, idx) => {
              const heightPct = item.count === 0 ? 6 : Math.max(14, Math.round((item.count / maxClassCount) * 100));
              const barColors = [
                'bg-teal-500',
                'bg-sky-500',
                'bg-indigo-500',
                'bg-emerald-500',
                'bg-amber-500',
                'bg-rose-400',
              ];
              return (
                <div key={item.kode} className="flex flex-col items-center justify-end h-full gap-1.5">
                  <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                    {item.count}
                  </span>
                  <div className="w-full max-w-[34px] flex-1 flex items-end bg-slate-100 rounded-lg overflow-hidden p-0.5">
                    <div
                      className={`w-full rounded-md transition-all duration-300 ${
                        item.count === 0 ? 'bg-slate-200' : barColors[idx % barColors.length]
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="font-mono text-xs font-medium text-slate-600">
                    {item.kode}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col justify-between space-y-5">
          <div>
            <h3 className="font-display text-base font-bold text-slate-800">
              Statistik Komposisi Siswa
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan jenis kelamin & tingkat kelas
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-700">
                <span>Laki-laki</span>
                <span className="font-mono tabular-nums">
                  {totalLaki} ({totalSiswa ? Math.round((totalLaki / totalSiswa) * 100) : 0}%)
                </span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-sky-500 rounded-full"
                  style={{ width: `${totalSiswa ? (totalLaki / totalSiswa) * 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-700">
                <span>Perempuan</span>
                <span className="font-mono tabular-nums">
                  {totalPerempuan} ({totalSiswa ? Math.round((totalPerempuan / totalSiswa) * 100) : 0}%)
                </span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-rose-400 rounded-full"
                  style={{ width: `${totalSiswa ? (totalPerempuan / totalSiswa) * 100 : 0}%` }}
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-2 text-center">
            <div className="bg-slate-50 rounded-xl p-2.5">
              <p className="text-[11px] text-slate-500">Kelas 7</p>
              <p className="font-mono text-base font-bold text-slate-800 tabular-nums">{kelas7}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-2.5">
              <p className="text-[11px] text-slate-500">Kelas 8</p>
              <p className="font-mono text-base font-bold text-slate-800 tabular-nums">{kelas8}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-2.5">
              <p className="text-[11px] text-slate-500">Kelas 9</p>
              <p className="font-mono text-base font-bold text-slate-800 tabular-nums">{kelas9}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
