import {
  Calculator,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppDatabase,
  AttendanceStatus,
  GradeRecord,
  JournalEntry,
  TeacherSubjectAssignment,
  UserSession,
} from '../types';
import {
  exportAttendancePdf,
  exportRaporPdf,
  exportRaporStudentToXlsx,
} from '../utils/exportHelpers';
import { DashboardOverview } from './DashboardOverview';
import { ToastNotification, type ToastNotice } from './ToastNotification';

export type GuruTab =
  | 'dashboard'
  | 'jurnal'
  | 'penilaian'
  | 'absensi'
  | 'cetak_absen'
  | 'cetak_rapor';

interface GuruModuleProps {
  activeTab: GuruTab;
  session: UserSession;
  database: AppDatabase;
  onDatabaseUpdate: (nextDb: AppDatabase) => void;
}

export function GuruModule({
  activeTab,
  session,
  database,
  onDatabaseUpdate,
}: GuruModuleProps) {
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.token}`,
  };

  const notify = (type: 'success' | 'error', text: string) => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    const id = Date.now() + Math.random();
    const durationMs = 3000;
    setNotice({ id, type, text, durationMs });
    noticeTimerRef.current = setTimeout(() => {
      setNotice((curr) => (curr?.id === id ? null : curr));
    }, durationMs);
  };

  // Determine whether logged-in teacher is assigned as Wali Kelas in Admin
  const myHomerooms = useMemo(() => {
    return database.homeroomTeachers.filter(
      (h) => h.namaGuru.toLowerCase() === session.fullName.toLowerCase()
    );
  }, [database.homeroomTeachers, session.fullName]);

  const isWaliKelas = myHomerooms.length > 0;

  // Teacher's subject assignments from Admin
  const myAssignments = useMemo(() => {
    const matched = database.teacherSubjects.filter(
      (ts) => ts.namaGuru.toLowerCase() === session.fullName.toLowerCase()
    );
    return matched;
  }, [database.teacherSubjects, session.fullName]);

  // --- MENU JURNAL PEMBELAJARAN STATE ---
  const [showJournalForm, setShowJournalForm] = useState(false);
  const [editingJournalId, setEditingJournalId] = useState<string | null>(null);
  const [jTanggal, setJTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [jKelas, setJKelas] = useState(database.classes[0]?.kodeKelas || '7A');
  const [jJamKe, setJJamKe] = useState('1-2');
  const [jCapaian, setJCapaian] = useState('');
  const [jTujuan, setJTujuan] = useState('');
  const [jKbm, setJKbm] = useState('');
  const [jRefleksi, setJRefleksi] = useState('');
  const [jTidakHadir, setJTidakHadir] = useState('Nihil');
  const [jFilterKelas, setJFilterKelas] = useState('');

  const resetJournalForm = () => {
    setShowJournalForm(false);
    setEditingJournalId(null);
    setJTanggal(new Date().toISOString().slice(0, 10));
    setJKelas(database.classes[0]?.kodeKelas || '7A');
    setJJamKe('1-2');
    setJCapaian('');
    setJTujuan('');
    setJKbm('');
    setJRefleksi('');
    setJTidakHadir('Nihil');
  };

  const handleSaveJournal = async (e: FormEvent) => {
    e.preventDefault();
    if (!jTanggal || !jKelas || !jCapaian.trim()) {
      notify('error', 'Hari/Tanggal, Kelas, dan Capaian Pembelajaran wajib diisi.');
      return;
    }
    const url = editingJournalId ? `/api/guru/journals/${editingJournalId}` : '/api/guru/journals';
    const method = editingJournalId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: authHeaders,
      body: JSON.stringify({
        hariTanggal: jTanggal,
        kelas: jKelas,
        jamKe: jJamKe,
        capaianPembelajaran: jCapaian.trim(),
        tujuanPembelajaran: jTujuan.trim(),
        kbm: jKbm.trim(),
        refleksiDanAsesmen: jRefleksi.trim(),
        siswaTidakHadir: jTidakHadir.trim() || 'Nihil',
      }),
    });
    const data = await res.json();
    if (res.ok) {
      onDatabaseUpdate(data);
      notify('success', editingJournalId ? 'Jurnal pembelajaran diperbarui.' : 'Jurnal pembelajaran tersimpan.');
      resetJournalForm();
    } else {
      notify('error', data.error || 'Gagal menyimpan jurnal.');
    }
  };

  const handleEditJournal = (j: JournalEntry) => {
    setEditingJournalId(j.id);
    setJTanggal(j.hariTanggal);
    setJKelas(j.kelas);
    setJJamKe(j.jamKe);
    setJCapaian(j.capaianPembelajaran);
    setJTujuan(j.tujuanPembelajaran);
    setJKbm(j.kbm);
    setJRefleksi(j.refleksiDanAsesmen);
    setJTidakHadir(j.siswaTidakHadir);
    setShowJournalForm(true);
  };

  const handleDeleteJournal = async (id: string) => {
    const res = await fetch(`/api/guru/journals/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      onDatabaseUpdate(await res.json());
      notify('success', 'Entri jurnal dihapus.');
    } else {
      notify('error', 'Gagal menghapus entri jurnal.');
    }
  };

  // --- MENU RAPOR ONLINE: DATA PENILAIAN ---
  const [tahunPelajaran, setTahunPelajaran] = useState('2025/2026');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [selectedAssignment, setSelectedAssignment] = useState<TeacherSubjectAssignment | null>(null);
  const [penilaianSubTab, setPenilaianSubTab] = useState<
    'ruang_lingkup' | 'akhir_semester' | 'hasil_sisipan' | 'hasil_akhir'
  >('ruang_lingkup');

  // Active assignment auto-selection if available
  useEffect(() => {
    if (!selectedAssignment && myAssignments.length > 0) {
      setSelectedAssignment(myAssignments[0]);
    }
  }, [myAssignments, selectedAssignment]);

  const assignmentKey = selectedAssignment
    ? `${tahunPelajaran}|${semester}|${selectedAssignment.kelas}|${selectedAssignment.kodeMapel}`
    : '';

  // KKTP state
  const existingKktp = database.kktpSettings.find((k) => k.assignmentKey === assignmentKey);
  const [kktpValue, setKktpValue] = useState<number>(75);
  const [kktpCp, setKktpCp] = useState<string>('');
  const [kktpBaik, setKktpBaik] = useState<string>('Menunjukkan penguasaan yang sangat baik dalam');
  const [kktpBimbingan, setKktpBimbingan] = useState<string>('Perlu bimbingan dan pendampingan lebih lanjut pada materi');

  useEffect(() => {
    if (existingKktp) {
      setKktpValue(existingKktp.kktp);
      setKktpCp(existingKktp.capaianPembelajaran);
      setKktpBaik(existingKktp.deskripsiBaik || 'Menunjukkan penguasaan yang sangat baik dalam');
      setKktpBimbingan(existingKktp.deskripsiPerluBimbingan || 'Perlu bimbingan dan pendampingan lebih lanjut pada materi');
    } else if (selectedAssignment) {
      setKktpValue(75);
      setKktpCp(`Capaian Pembelajaran ${selectedAssignment.pelajaran} Fase D (${selectedAssignment.kurikulum})`);
      setKktpBaik('Menunjukkan penguasaan yang sangat baik dalam');
      setKktpBimbingan('Perlu bimbingan dan pendampingan lebih lanjut pada materi');
    }
  }, [assignmentKey, existingKktp, selectedAssignment]);

  const handleSaveKktp = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAssignment) return;
    const res = await fetch('/api/guru/kktp', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        assignmentKey,
        tahunPelajaran,
        semester,
        kelas: selectedAssignment.kelas,
        kodeMapel: selectedAssignment.kodeMapel,
        kktp: kktpValue,
        capaianPembelajaran: kktpCp,
        deskripsiBaik: kktpBaik,
        deskripsiPerluBimbingan: kktpBimbingan,
      }),
    });
    if (res.ok) {
      onDatabaseUpdate(await res.json());
      notify('success', 'Setting Interval KKTP berhasil disimpan.');
    } else {
      notify('error', 'Gagal menyimpan KKTP.');
    }
  };

  // Students in selected class
  const classStudents = useMemo(() => {
    if (!selectedAssignment) return [];
    return database.students
      .filter((s) => s.kelas === selectedAssignment.kelas)
      .sort((a, b) => a.namaSiswa.localeCompare(b.namaSiswa, 'id'));
  }, [database.students, selectedAssignment]);

  // Local grade editing map keyed by studentId
  const [localGrades, setLocalGrades] = useState<Record<string, Partial<GradeRecord>>>({});

  useEffect(() => {
    if (!selectedAssignment) return;
    const nextMap: Record<string, Partial<GradeRecord>> = {};
    for (const s of classStudents) {
      const found = database.grades.find(
        (g) => g.assignmentKey === assignmentKey && g.studentId === s.id
      );
      nextMap[s.id] = found
        ? { ...found }
        : {
            studentId: s.id,
            namaSiswa: s.namaSiswa,
            sumatif1: null,
            sumatif2: null,
            sumatif3: null,
            sts: null,
            sas: null,
            sumatif1Saved: false,
            sumatif2Saved: false,
            sumatif3Saved: false,
            stsSaved: false,
            sasSaved: false,
            nilaiSisipan: null,
            capaianSisipan: '',
            nilaiAkhir: null,
            capaianAkhir: '',
          };
    }
    setLocalGrades(nextMap);
  }, [assignmentKey, classStudents, database.grades, selectedAssignment]);

  const updateLocalField = (
    studentId: string,
    field: 'sumatif1' | 'sumatif2' | 'sumatif3' | 'sts' | 'sas',
    raw: string
  ) => {
    const val = raw === '' ? null : Math.min(100, Math.max(0, Number(raw)));
    setLocalGrades((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        [field]: Number.isNaN(val as number) ? null : val,
      },
    }));
  };

  const saveSingleGradeField = async (
    studentId: string,
    namaSiswa: string,
    field: 'sumatif1' | 'sumatif2' | 'sumatif3' | 'sts' | 'sas'
  ) => {
    if (!selectedAssignment) return;
    const current = localGrades[studentId] || {};
    const savedFlagKey = `${field}Saved` as
      | 'sumatif1Saved'
      | 'sumatif2Saved'
      | 'sumatif3Saved'
      | 'stsSaved'
      | 'sasSaved';

    const payloadRecord = {
      assignmentKey,
      tahunPelajaran,
      semester,
      kelas: selectedAssignment.kelas,
      kodeMapel: selectedAssignment.kodeMapel,
      pelajaran: selectedAssignment.pelajaran,
      namaGuru: selectedAssignment.namaGuru,
      studentId,
      namaSiswa,
      [field]: current[field] ?? 0,
      [savedFlagKey]: true,
    };

    const res = await fetch('/api/guru/grades', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ records: [payloadRecord] }),
    });
    if (res.ok) {
      onDatabaseUpdate(await res.json());
      notify('success', `Nilai ${field.toUpperCase()} untuk ${namaSiswa} tersimpan.`);
    } else {
      notify('error', `Gagal menyimpan nilai ${field.toUpperCase()} untuk ${namaSiswa}.`);
    }
  };

  const buildCapaianText = (score: number): string => {
    const cp = kktpCp || `${selectedAssignment?.pelajaran || 'Mata Pelajaran'} (${selectedAssignment?.kurikulum || database.schoolProfile.kurikulum})`;
    if (score >= kktpValue + 12) {
      return `${kktpBaik} ${cp}.`;
    }
    if (score >= kktpValue) {
      return `Mencapai ketuntasan (${selectedAssignment?.kurikulum || database.schoolProfile.kurikulum}) dalam ${cp}.`;
    }
    return `${kktpBimbingan} ${cp}.`;
  };

  const handleComputeHasilSisipan = async () => {
    if (!selectedAssignment || classStudents.length === 0) return;
    const records = classStudents.map((s) => {
      const g = localGrades[s.id] || {};
      const sumatifs = [g.sumatif1, g.sumatif2, g.sumatif3].filter(
        (v): v is number => typeof v === 'number'
      );
      const naSumatif = sumatifs.length > 0
        ? sumatifs.reduce((a, b) => a + b, 0) / sumatifs.length
        : 0;
      const stsVal = typeof g.sts === 'number' ? g.sts : 0;
      const nilaiSisipan = Math.round(((naSumatif + stsVal) / 2) * 100) / 100;
      return {
        assignmentKey,
        tahunPelajaran,
        semester,
        kelas: selectedAssignment.kelas,
        kodeMapel: selectedAssignment.kodeMapel,
        pelajaran: selectedAssignment.pelajaran,
        namaGuru: selectedAssignment.namaGuru,
        studentId: s.id,
        namaSiswa: s.namaSiswa,
        nilaiSisipan,
        capaianSisipan: buildCapaianText(nilaiSisipan),
      };
    });

    const res = await fetch('/api/guru/grades', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ records }),
    });
    if (res.ok) {
      onDatabaseUpdate(await res.json());
      notify('success', 'Nilai Sisipan dan Capaian Kompetensi berhasil dihitung ulang.');
    } else {
      notify('error', 'Gagal menyimpan Nilai Sisipan.');
    }
  };

  const handleComputeHasilAkhir = async () => {
    if (!selectedAssignment || classStudents.length === 0) return;
    const records = classStudents.map((s) => {
      const g = localGrades[s.id] || {};
      const sumatifs = [g.sumatif1, g.sumatif2, g.sumatif3].filter(
        (v): v is number => typeof v === 'number'
      );
      const naSumatif = sumatifs.length > 0
        ? sumatifs.reduce((a, b) => a + b, 0) / sumatifs.length
        : 0;

      const akhirInputs = [g.sts, g.sas].filter((v): v is number => typeof v === 'number');
      const naAkhirSemester = akhirInputs.length > 0
        ? akhirInputs.reduce((a, b) => a + b, 0) / akhirInputs.length
        : 0;

      const nilaiAkhir = Math.round(((naSumatif + naAkhirSemester) / 2) * 100) / 100;
      return {
        assignmentKey,
        tahunPelajaran,
        semester,
        kelas: selectedAssignment.kelas,
        kodeMapel: selectedAssignment.kodeMapel,
        pelajaran: selectedAssignment.pelajaran,
        namaGuru: selectedAssignment.namaGuru,
        studentId: s.id,
        namaSiswa: s.namaSiswa,
        nilaiAkhir,
        capaianAkhir: buildCapaianText(nilaiAkhir),
      };
    });

    const res = await fetch('/api/guru/grades', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ records }),
    });
    if (res.ok) {
      onDatabaseUpdate(await res.json());
      notify('success', 'Nilai Akhir dan Capaian Kompetensi berhasil dihitung ulang.');
    } else {
      notify('error', 'Gagal menyimpan Nilai Akhir.');
    }
  };

  // --- MENU ABSENSI (WALI KELAS ONLY) ---
  const [absenTanggal, setAbsenTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [absenKelas, setAbsenKelas] = useState(myHomerooms[0]?.kelas || '');
  const [absenDraft, setAbsenDraft] = useState<Record<string, AttendanceStatus>>({});

  useEffect(() => {
    if (myHomerooms.length > 0 && !absenKelas) {
      setAbsenKelas(myHomerooms[0].kelas);
    }
  }, [myHomerooms, absenKelas]);

  const absenStudents = useMemo(() => {
    return database.students
      .filter((s) => s.kelas === absenKelas)
      .sort((a, b) => a.namaSiswa.localeCompare(b.namaSiswa, 'id'));
  }, [database.students, absenKelas]);

  useEffect(() => {
    const next: Record<string, AttendanceStatus> = {};
    for (const s of absenStudents) {
      const rec = database.attendance.find(
        (a) => a.tanggal === absenTanggal && a.kelas === absenKelas && a.studentId === s.id
      );
      next[s.id] = rec ? rec.status : 'Hadir';
    }
    setAbsenDraft(next);
  }, [absenStudents, absenTanggal, absenKelas, database.attendance]);

  const handleSaveStudentAttendance = async (studentId: string, namaSiswa: string) => {
    const status = absenDraft[studentId] || 'Hadir';
    const res = await fetch('/api/guru/attendance', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        tanggal: absenTanggal,
        kelas: absenKelas,
        studentId,
        namaSiswa,
        status,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      onDatabaseUpdate(data);
      notify('success', `Absensi ${namaSiswa} (${status}) tersimpan.`);
    } else {
      notify('error', data.error || 'Gagal menyimpan absensi.');
    }
  };

  // --- MENU CETAK ABSEN SISWA (WALI KELAS ONLY) ---
  const [rekapMode, setRekapMode] = useState<'bulanan' | 'mingguan'>('bulanan');
  const [rekapBulan, setRekapBulan] = useState(() => new Date().toISOString().slice(0, 7));
  const [rekapMingguStart, setRekapMingguStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [rekapKelas, setRekapKelas] = useState(myHomerooms[0]?.kelas || '');
  const [rekapFilterStudentId, setRekapFilterStudentId] = useState('all');

  useEffect(() => {
    if (myHomerooms.length > 0 && !rekapKelas) {
      setRekapKelas(myHomerooms[0].kelas);
    }
  }, [myHomerooms, rekapKelas]);

  const rekapRows = useMemo(() => {
    const targetStudents = database.students
      .filter((s) => s.kelas === rekapKelas)
      .filter((s) => rekapFilterStudentId === 'all' || s.id === rekapFilterStudentId)
      .sort((a, b) => a.namaSiswa.localeCompare(b.namaSiswa, 'id'));

    return targetStudents.map((s) => {
      const records = database.attendance.filter((a) => {
        if (a.kelas !== rekapKelas || a.studentId !== s.id) return false;
        if (rekapMode === 'bulanan') {
          return a.tanggal.startsWith(rekapBulan);
        }
        // Mingguan: 7-day window starting rekapMingguStart
        const start = new Date(rekapMingguStart);
        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        const d = new Date(a.tanggal);
        return d >= start && d <= end;
      });
      return {
        student: s,
        namaSiswa: s.namaSiswa,
        hadir: records.filter((r) => r.status === 'Hadir').length,
        sakit: records.filter((r) => r.status === 'Sakit').length,
        ijin: records.filter((r) => r.status === 'Ijin').length,
        alpha: records.filter((r) => r.status === 'Alpha').length,
        records,
      };
    });
  }, [database.students, database.attendance, rekapKelas, rekapFilterStudentId, rekapMode, rekapBulan, rekapMingguStart]);

  // --- MENU CETAK RAPOR (WALI KELAS ONLY) ---
  const [raporKelas, setRaporKelas] = useState(myHomerooms[0]?.kelas || '');
  const [raporTahun, setRaporTahun] = useState('2025/2026');
  const [raporSemester, setRaporSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [raporStudentId, setRaporStudentId] = useState('');
  const [showRaporPreview, setShowRaporPreview] = useState(false);

  useEffect(() => {
    if (myHomerooms.length > 0 && !raporKelas) {
      setRaporKelas(myHomerooms[0].kelas);
    }
  }, [myHomerooms, raporKelas]);

  const raporStudents = useMemo(() => {
    return database.students
      .filter((s) => s.kelas === raporKelas)
      .sort((a, b) => a.namaSiswa.localeCompare(b.namaSiswa, 'id'));
  }, [database.students, raporKelas]);

  useEffect(() => {
    if (raporStudents.length > 0 && !raporStudents.some((s) => s.id === raporStudentId)) {
      setRaporStudentId(raporStudents[0].id);
    }
  }, [raporStudents, raporStudentId]);

  const selectedRaporStudent = raporStudents.find((s) => s.id === raporStudentId) || null;

  const selectedRaporGrades = useMemo(() => {
    if (!selectedRaporStudent) return [];
    return database.grades
      .filter(
        (g) =>
          g.studentId === selectedRaporStudent.id &&
          g.kelas === raporKelas &&
          g.tahunPelajaran === raporTahun &&
          g.semester === raporSemester
      )
      .sort((a, b) => a.pelajaran.localeCompare(b.pelajaran, 'id'));
  }, [database.grades, selectedRaporStudent, raporKelas, raporTahun, raporSemester]);

  const selectedRaporAttendance = useMemo(() => {
    if (!selectedRaporStudent) return { hadir: 0, sakit: 0, ijin: 0, alpha: 0 };
    const recs = database.attendance.filter(
      (a) => a.studentId === selectedRaporStudent.id && a.kelas === raporKelas
    );
    return {
      hadir: recs.filter((r) => r.status === 'Hadir').length,
      sakit: recs.filter((r) => r.status === 'Sakit').length,
      ijin: recs.filter((r) => r.status === 'Ijin').length,
      alpha: recs.filter((r) => r.status === 'Alpha').length,
    };
  }, [database.attendance, selectedRaporStudent, raporKelas]);

  const raporWaliName =
    database.homeroomTeachers.find((h) => h.kelas === raporKelas)?.namaGuru || session.fullName;

  // Journal filtered list
  const filteredJournals = database.journals.filter(
    (j) => !jFilterKelas || j.kelas === jFilterKelas
  );

  // Wali Kelas for currently selected assessment class
  const assignedHomeroomForClass = selectedAssignment
    ? database.homeroomTeachers.find((h) => h.kelas === selectedAssignment.kelas)
    : null;

  return (
    <div className="space-y-6">
      <ToastNotification notice={notice} onClose={() => setNotice(null)} />

      {activeTab === 'dashboard' && (
        <DashboardOverview session={session} database={database} />
      )}

      {/* --- MENU JURNAL PEMBELAJARAN --- */}
      {activeTab === 'jurnal' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Jurnal Pembelajaran & Jadwal Mengajar
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Catat pelaksanaan KBM, capaian & tujuan pembelajaran, refleksi guru, asesmen, serta siswa tidak hadir setiap hari.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={jFilterKelas}
                onChange={(e) => setJFilterKelas(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">Semua Kelas</option>
                {database.classes.map((c) => (
                  <option key={c.id} value={c.kodeKelas}>Kelas {c.kodeKelas}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  resetJournalForm();
                  setShowJournalForm(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Isi Jurnal Mengajar</span>
              </button>
            </div>
          </div>

          {showJournalForm && (
            <form
              onSubmit={handleSaveJournal}
              className="p-5 rounded-xl bg-[#F7FAF9] border border-teal-200/70 grid grid-cols-1 md:grid-cols-12 gap-4"
            >
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">Hari / Tanggal</label>
                <input
                  type="date"
                  value={jTanggal}
                  onChange={(e) => setJTanggal(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">Kelas</label>
                <select
                  value={jKelas}
                  onChange={(e) => setJKelas(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  {database.classes.map((c) => (
                    <option key={c.id} value={c.kodeKelas}>{c.kodeKelas}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">Jam Ke-</label>
                <input
                  type="text"
                  value={jJamKe}
                  onChange={(e) => setJJamKe(e.target.value)}
                  placeholder="cth: 1-2"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono"
                />
              </div>
              <div className="md:col-span-6">
                <label className="block text-xs font-medium text-slate-600 mb-1">Capaian Pembelajaran</label>
                <textarea
                  rows={2}
                  value={jCapaian}
                  onChange={(e) => setJCapaian(e.target.value)}
                  placeholder="Tuliskan capaian pembelajaran..."
                  className="w-full p-3 rounded-lg border border-slate-200 bg-white text-sm"
                />
              </div>
              <div className="md:col-span-6">
                <label className="block text-xs font-medium text-slate-600 mb-1">Tujuan Pembelajaran</label>
                <textarea
                  rows={2}
                  value={jTujuan}
                  onChange={(e) => setJTujuan(e.target.value)}
                  placeholder="Tuliskan tujuan pembelajaran..."
                  className="w-full p-3 rounded-lg border border-slate-200 bg-white text-sm"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">KBM (Kegiatan Belajar Mengajar)</label>
                <textarea
                  rows={2}
                  value={jKbm}
                  onChange={(e) => setJKbm(e.target.value)}
                  placeholder="Ringkasan aktivitas KBM..."
                  className="w-full p-3 rounded-lg border border-slate-200 bg-white text-sm"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-slate-600 mb-1">Refleksi Guru & Asesmen Pembelajaran</label>
                <textarea
                  rows={2}
                  value={jRefleksi}
                  onChange={(e) => setJRefleksi(e.target.value)}
                  placeholder="Catatan refleksi & bentuk asesmen..."
                  className="w-full p-3 rounded-lg border border-slate-200 bg-white text-sm"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">Siswa Tidak Hadir</label>
                <textarea
                  rows={2}
                  value={jTidakHadir}
                  onChange={(e) => setJTidakHadir(e.target.value)}
                  placeholder="Nama siswa atau Nihil"
                  className="w-full p-3 rounded-lg border border-slate-200 bg-white text-sm"
                />
              </div>
              <div className="md:col-span-12 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetJournalForm}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                >
                  {editingJournalId ? 'Perbarui Jurnal' : 'Simpan Jurnal'}
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-3">No</th>
                  <th className="py-3 px-3">Hari/Tanggal</th>
                  <th className="py-3 px-3">Kelas</th>
                  <th className="py-3 px-3">Jam Ke-</th>
                  <th className="py-3 px-3">Capaian Pembelajaran</th>
                  <th className="py-3 px-3">Tujuan Pembelajaran</th>
                  <th className="py-3 px-3">KBM</th>
                  <th className="py-3 px-3">Refleksi Guru & Asesmen</th>
                  <th className="py-3 px-3">Siswa Tidak Hadir</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJournals.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-500 text-xs">
                      Belum ada jurnal pembelajaran tercatat. Klik "Isi Jurnal Mengajar" untuk menambah entri harian.
                    </td>
                  </tr>
                ) : (
                  filteredJournals.map((j, idx) => (
                    <tr key={j.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono text-xs">
                        <div>{j.hariTanggal}</div>
                        <div className="text-[11px] text-slate-500 font-sans">{j.namaGuru}</div>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold">{j.kelas}</td>
                      <td className="py-3 px-3 font-mono">{j.jamKe}</td>
                      <td className="py-3 px-3 max-w-[180px] text-xs text-slate-700">{j.capaianPembelajaran}</td>
                      <td className="py-3 px-3 max-w-[180px] text-xs text-slate-700">{j.tujuanPembelajaran}</td>
                      <td className="py-3 px-3 max-w-[160px] text-xs text-slate-700">{j.kbm}</td>
                      <td className="py-3 px-3 max-w-[180px] text-xs text-slate-700">{j.refleksiDanAsesmen}</td>
                      <td className="py-3 px-3 text-xs text-slate-700">{j.siswaTidakHadir}</td>
                      <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => handleEditJournal(j)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteJournal(j.id)}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- MENU RAPOR ONLINE: DATA PENILAIAN --- */}
      {activeTab === 'penilaian' && (
        <div className="space-y-6">
          {/* Tahun Pelajaran, Semester & Wali Kelas Header */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Rapor Online — Data Penilaian
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih Tahun Pelajaran, Semester, dan Kelas mengajar yang ditetapkan oleh Admin.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Tahun Pelajaran
                  </label>
                  <select
                    value={tahunPelajaran}
                    onChange={(e) => setTahunPelajaran(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono"
                  >
                    <option value="2024/2025">2024/2025</option>
                    <option value="2025/2026">2025/2026</option>
                    <option value="2026/2027">2026/2027</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Semester
                  </label>
                  <select
                    value={semester}
                    onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
                    className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    <option value="Ganjil">Ganjil</option>
                    <option value="Genap">Genap</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Automatic Wali Kelas Info Banner */}
            <div className="p-4 rounded-xl bg-[#EEF6F4] border border-teal-200/70 text-sm text-slate-800 space-y-1">
              <div className="font-semibold text-teal-900">Informasi Wali Kelas (Terhubung Admin)</div>
              {isWaliKelas ? (
                <p className="text-xs sm:text-sm text-slate-700">
                  Anda ditunjuk sebagai Wali Kelas: <strong className="text-teal-900">{myHomerooms.map((h) => `${h.namaGuru} (${h.tugasTambahan})`).join(', ')}</strong>. Menu Absensi, Cetak Absen Siswa, dan Cetak Rapor aktif pada sidebar Anda.
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-slate-700">
                  Anda login sebagai Guru Mata Pelajaran (bukan Wali Kelas). Daftar Wali Kelas resmi yang ditunjuk Admin:{' '}
                  <span className="font-medium text-slate-900">
                    {database.homeroomTeachers.length > 0
                      ? database.homeroomTeachers.map((h) => `${h.kelas}: ${h.namaGuru}`).join(' · ')
                      : 'Belum ditetapkan di Admin'}
                  </span>
                  {assignedHomeroomForClass && (
                    <span className="block mt-1 text-xs text-teal-800">
                      Wali Kelas untuk kelas {selectedAssignment?.kelas} yang dipilih: <strong>{assignedHomeroomForClass.namaGuru}</strong>
                    </span>
                  )}
                </p>
              )}
            </div>

            {/* Mengajar: Horizontal Row of Prominent Class Buttons */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-600">
                Mengajar (Klik tombol kelas untuk membuka lembar penilaian)
              </div>
              {myAssignments.length === 0 ? (
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-800">
                  Belum ada penugasan kelas untuk nama guru <strong>{session.fullName}</strong> pada menu Admin → Guru Mata Pelajaran. Hubungi Admin untuk menetapkan kelas & mata pelajaran Anda.
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {myAssignments.map((asg) => {
                    const isSelected = selectedAssignment?.id === asg.id;
                    return (
                      <button
                        key={asg.id}
                        type="button"
                        onClick={() => setSelectedAssignment(asg)}
                        className={`px-6 py-4 rounded-2xl border text-left transition-all min-w-[210px] ${
                          isSelected
                            ? 'bg-teal-700 border-teal-700 text-white shadow-sm'
                            : 'bg-[#F6FAF9] border-teal-200/80 text-slate-800 hover:border-teal-500 hover:bg-teal-50'
                        }`}
                      >
                        <div className="font-display text-lg font-bold">
                          Kelas {asg.kelas} · {asg.kodeMapel}
                        </div>
                        <div className={`text-xs mt-0.5 ${isSelected ? 'text-teal-100' : 'text-slate-600'}`}>
                          {asg.pelajaran} · {asg.kurikulum}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {selectedAssignment && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-6">
              {/* Auto-fetched Assessment Header */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Mata Pelajaran</span>
                  <span className="font-semibold text-slate-900">{selectedAssignment.pelajaran}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Pengajar</span>
                  <span className="font-semibold text-slate-900">{selectedAssignment.namaGuru}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Kurikulum</span>
                  <span className="font-semibold text-slate-900">{selectedAssignment.kurikulum}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Kelas</span>
                  <span className="font-mono font-semibold text-slate-900">{selectedAssignment.kelas}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Semester</span>
                  <span className="font-semibold text-slate-900">{semester} ({tahunPelajaran})</span>
                </div>
              </div>

              {/* Setting Interval KKTP */}
              <form
                onSubmit={handleSaveKktp}
                className="p-4 rounded-xl bg-[#F8FBFA] border border-teal-200/70 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
              >
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Interval KKTP (0-100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={kktpValue}
                    onChange={(e) => setKktpValue(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Capaian Pembelajaran ({selectedAssignment.kurikulum})
                  </label>
                  <input
                    type="text"
                    value={kktpCp}
                    onChange={(e) => setKktpCp(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Prefix Deskripsi Capaian Baik
                  </label>
                  <input
                    type="text"
                    value={kktpBaik}
                    onChange={(e) => setKktpBaik(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    className="w-full h-10 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Simpan KKTP</span>
                  </button>
                </div>
              </form>

              {/* 4 Sub-Tabs: Ruang Lingkup, Akhir Semester, Hasil Sisipan, Hasil Akhir */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <button
                  type="button"
                  onClick={() => setPenilaianSubTab('ruang_lingkup')}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    penilaianSubTab === 'ruang_lingkup'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  1. Ruang Lingkup (Sumatif 1, 2, 3)
                </button>
                <button
                  type="button"
                  onClick={() => setPenilaianSubTab('akhir_semester')}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    penilaianSubTab === 'akhir_semester'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  2. Akhir Semester / Asesmen (STS & SAS)
                </button>
                <button
                  type="button"
                  onClick={() => setPenilaianSubTab('hasil_sisipan')}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    penilaianSubTab === 'hasil_sisipan'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  3. Hasil Sisipan
                </button>
                <button
                  type="button"
                  onClick={() => setPenilaianSubTab('hasil_akhir')}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    penilaianSubTab === 'hasil_akhir'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  4. Hasil Akhir
                </button>
              </div>

              {/* 1. Ruang Lingkup (Sumatif 1, 2, 3) */}
              {penilaianSubTab === 'ruang_lingkup' && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-600">
                    Isikan nilai rentang 0–100 untuk Sumatif 1 (Tugas Siswa), Sumatif 2 (Ulangan 1), dan Sumatif 3 (Ulangan 2). Klik tombol <strong>Simpan</strong> di sebelah kotak nilai; kotak akan berubah menjadi <strong>hijau</strong> setelah tersimpan.
                  </p>
                  <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-3 w-12">No</th>
                          <th className="py-3 px-3">Nama Siswa</th>
                          <th className="py-3 px-3">Sumatif 1 (Tugas Siswa)</th>
                          <th className="py-3 px-3">Sumatif 2 (Ulangan Siswa)</th>
                          <th className="py-3 px-3">Sumatif 3 (Ulangan Siswa)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {classStudents.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                              Belum ada siswa di kelas {selectedAssignment.kelas}. Tambahkan di Menu Siswa Admin.
                            </td>
                          </tr>
                        ) : (
                          classStudents.map((s, idx) => {
                            const g = localGrades[s.id] || {};
                            return (
                              <tr key={s.id} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                                <td className="py-2.5 px-3 font-medium text-slate-800">{s.namaSiswa}</td>
                                {(['sumatif1', 'sumatif2', 'sumatif3'] as const).map((field) => {
                                  const isSaved = Boolean(g[`${field}Saved`]);
                                  return (
                                    <td key={field} className="py-2.5 px-3">
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="number"
                                          min={0}
                                          max={100}
                                          value={g[field] ?? ''}
                                          onChange={(e) => updateLocalField(s.id, field, e.target.value)}
                                          placeholder="0-100"
                                          className={`w-20 h-9 px-2.5 rounded-lg border text-sm font-mono tabular-nums focus:outline-none ${
                                            isSaved
                                              ? 'bg-emerald-100 border-emerald-500 text-emerald-900 font-semibold'
                                              : 'bg-white border-slate-200 text-slate-800'
                                          }`}
                                        />
                                        <button
                                          type="button"
                                          onClick={() => saveSingleGradeField(s.id, s.namaSiswa, field)}
                                          className={`h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                                            isSaved
                                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                              : 'bg-teal-700 hover:bg-teal-800 text-white'
                                          }`}
                                        >
                                          Simpan
                                        </button>
                                      </div>
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 2. Akhir Semester (STS & SAS) */}
              {penilaianSubTab === 'akhir_semester' && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-600">
                    Isikan nilai Sumatif Tengah Semester (STS) dan Sumatif Akhir Semester (SAS) rentang 0–100. Klik <strong>Simpan</strong> pada masing-masing siswa hingga kotak berubah hijau.
                  </p>
                  <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4 w-12">No</th>
                          <th className="py-3 px-4">Nama Siswa</th>
                          <th className="py-3 px-4">Nilai STS (Ulangan Tengah Semester)</th>
                          <th className="py-3 px-4">Nilai SAS (Ulangan Akhir Semester)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {classStudents.map((s, idx) => {
                          const g = localGrades[s.id] || {};
                          return (
                            <tr key={s.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                              <td className="py-2.5 px-4 font-medium text-slate-800">{s.namaSiswa}</td>
                              {(['sts', 'sas'] as const).map((field) => {
                                const isSaved = Boolean(g[`${field}Saved`]);
                                return (
                                  <td key={field} className="py-2.5 px-4">
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={g[field] ?? ''}
                                        onChange={(e) => updateLocalField(s.id, field, e.target.value)}
                                        placeholder="0-100"
                                        className={`w-24 h-9 px-3 rounded-lg border text-sm font-mono tabular-nums focus:outline-none ${
                                          isSaved
                                            ? 'bg-emerald-100 border-emerald-500 text-emerald-900 font-semibold'
                                            : 'bg-white border-slate-200 text-slate-800'
                                        }`}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => saveSingleGradeField(s.id, s.namaSiswa, field)}
                                        className={`h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                                          isSaved
                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                            : 'bg-teal-700 hover:bg-teal-800 text-white'
                                        }`}
                                      >
                                        Simpan
                                      </button>
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 3. Hasil Sisipan */}
              {penilaianSubTab === 'hasil_sisipan' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-amber-50/70 border border-amber-200">
                    <ul className="text-xs text-amber-950 space-y-1 list-disc list-inside">
                      <li>Nilai diambil dari (rata-rata lingkup materi (NA Sumatif) + STS) / 2</li>
                      <li>Jika Capaian Kompetensi tidak muncul bisa klik Hitung ulang nilai akhir atau klik Tab Hasil Sisipan lagi.</li>
                    </ul>
                    <button
                      type="button"
                      onClick={handleComputeHasilSisipan}
                      className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Calculator className="w-4 h-4" />
                      <span>Hitung Nilai Akhir</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4 w-12">No</th>
                          <th className="py-3 px-4">Siswa</th>
                          <th className="py-3 px-4 w-32">Nilai Sisipan</th>
                          <th className="py-3 px-4">Capaian Kompetensi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {classStudents.map((s, idx) => {
                          const g = localGrades[s.id] || {};
                          return (
                            <tr key={s.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                              <td className="py-2.5 px-4 font-medium text-slate-800">{s.namaSiswa}</td>
                              <td className="py-2.5 px-4 font-mono font-bold text-teal-800 tabular-nums">
                                {g.nilaiSisipan ?? '-'}
                              </td>
                              <td className="py-2.5 px-4 text-xs text-slate-700">
                                {g.capaianSisipan || 'Klik "Hitung Nilai Akhir" untuk menampilkan capaian.'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 4. Hasil Akhir */}
              {penilaianSubTab === 'hasil_akhir' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-sky-50/70 border border-sky-200">
                    <ul className="text-xs text-sky-950 space-y-1 list-disc list-inside">
                      <li>Hasil yg ditampilkan adalah data perhitungan sebelum ada perubahan nilai.</li>
                      <li>Klik tombol Hitung ulang nilai sikap / akhir, untuk memperbarui nilai.</li>
                      <li>Nilai diambil dari (rata-rata lingkup materi (NA Sumatif) + Rata-rata akhir semester (NA Sumatif Akhir Semester)) / 2</li>
                      <li>Jika Capaian Kompetensi tidak muncul bisa klik Hitung ulang nilai akhir.</li>
                    </ul>
                    <button
                      type="button"
                      onClick={handleComputeHasilAkhir}
                      className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Calculator className="w-4 h-4" />
                      <span>Hitung Nilai Akhir</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4 w-12">No</th>
                          <th className="py-3 px-4">Siswa</th>
                          <th className="py-3 px-4 w-32">Nilai Akhir</th>
                          <th className="py-3 px-4">Capaian Kompetensi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {classStudents.map((s, idx) => {
                          const g = localGrades[s.id] || {};
                          return (
                            <tr key={s.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                              <td className="py-2.5 px-4 font-medium text-slate-800">{s.namaSiswa}</td>
                              <td className="py-2.5 px-4 font-mono font-bold text-teal-800 tabular-nums">
                                {g.nilaiAkhir ?? '-'}
                              </td>
                              <td className="py-2.5 px-4 text-xs text-slate-700">
                                {g.capaianAkhir || 'Klik "Hitung Nilai Akhir" untuk menampilkan capaian.'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* --- MENU ABSENSI (HANYA WALI KELAS) --- */}
      {activeTab === 'absensi' && isWaliKelas && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Absensi Siswa Harian (Wali Kelas)
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Isi kehadiran harian siswa (Hadir, Sakit, Ijin, Alpha) dan klik Simpan pada setiap baris siswa.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Kelas Ampuan</label>
                <select
                  value={absenKelas}
                  onChange={(e) => setAbsenKelas(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono bg-white"
                >
                  {myHomerooms.map((h) => (
                    <option key={h.id} value={h.kelas}>Kelas {h.kelas}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Tanggal Absensi</label>
                <input
                  type="date"
                  value={absenTanggal}
                  onChange={(e) => setAbsenTanggal(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-12">No</th>
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Keterangan (Hadir / Sakit / Ijin / Alpha)</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {absenStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      Belum ada siswa pada kelas {absenKelas}.
                    </td>
                  </tr>
                ) : (
                  absenStudents.map((s, idx) => {
                    const savedRec = database.attendance.find(
                      (a) => a.tanggal === absenTanggal && a.kelas === absenKelas && a.studentId === s.id
                    );
                    const currentVal = absenDraft[s.id] || 'Hadir';
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                        <td className="py-3 px-4 font-medium text-slate-800">{s.namaSiswa}</td>
                        <td className="py-3 px-4 font-mono text-slate-700">{s.kelas}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-2">
                            {(['Hadir', 'Sakit', 'Ijin', 'Alpha'] as const).map((status) => (
                              <button
                                key={status}
                                type="button"
                                onClick={() =>
                                  setAbsenDraft((prev) => ({ ...prev, [s.id]: status }))
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                                  currentVal === status
                                    ? status === 'Hadir'
                                      ? 'bg-emerald-600 border-emerald-600 text-white'
                                      : status === 'Sakit'
                                      ? 'bg-sky-600 border-sky-600 text-white'
                                      : status === 'Ijin'
                                      ? 'bg-amber-500 border-amber-500 text-white'
                                      : 'bg-rose-600 border-rose-600 text-white'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {status}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSaveStudentAttendance(s.id, s.namaSiswa)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium ${
                              savedRec && savedRec.status === currentVal
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'bg-teal-700 hover:bg-teal-800 text-white'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Simpan</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- MENU CETAK ABSEN SISWA (HANYA WALI KELAS) --- */}
      {activeTab === 'cetak_absen' && isWaliKelas && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Cetak Absen Siswa (Rekap Mingguan & Bulanan)
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekap kehadiran siswa dengan pengesahan otomatis Kepala Sekolah dari Setting Profil.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportAttendancePdf({
                  school: database.schoolProfile,
                  kelas: rekapKelas,
                  periodeLabel:
                    rekapMode === 'bulanan'
                      ? `Bulan ${rekapBulan}`
                      : `Mingguan mulai ${rekapMingguStart}`,
                  waliKelas: session.fullName,
                  rows: rekapRows,
                })
              }
              className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center gap-2 whitespace-nowrap self-start lg:self-auto"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Absen Siswa (PDF)</span>
            </button>
          </div>

          {/* Filters */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Mode Rekap</label>
              <select
                value={rekapMode}
                onChange={(e) => setRekapMode(e.target.value as 'bulanan' | 'mingguan')}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="bulanan">Rekap Bulanan</option>
                <option value="mingguan">Rekap Mingguan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {rekapMode === 'bulanan' ? 'Pilih Bulan' : 'Tanggal Awal Minggu'}
              </label>
              {rekapMode === 'bulanan' ? (
                <input
                  type="month"
                  value={rekapBulan}
                  onChange={(e) => setRekapBulan(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                />
              ) : (
                <input
                  type="date"
                  value={rekapMingguStart}
                  onChange={(e) => setRekapMingguStart(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Filter Kelas</label>
              <select
                value={rekapKelas}
                onChange={(e) => {
                  setRekapKelas(e.target.value);
                  setRekapFilterStudentId('all');
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono"
              >
                {myHomerooms.map((h) => (
                  <option key={h.id} value={h.kelas}>Kelas {h.kelas}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Filter Nama Siswa</label>
              <select
                value={rekapFilterStudentId}
                onChange={(e) => setRekapFilterStudentId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="all">Seluruh Siswa Kelas {rekapKelas}</option>
                {database.students
                  .filter((s) => s.kelas === rekapKelas)
                  .map((s) => (
                    <option key={s.id} value={s.id}>{s.namaSiswa}</option>
                  ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-12">No</th>
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4 text-center">H (Hadir)</th>
                  <th className="py-3 px-4 text-center">S (Sakit)</th>
                  <th className="py-3 px-4 text-center">I (Ijin)</th>
                  <th className="py-3 px-4 text-center">A (Alpha)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rekapRows.map((row, idx) => (
                  <tr key={row.student.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-800">{row.namaSiswa}</td>
                    <td className="py-2.5 px-4 text-center font-mono font-semibold text-emerald-700 tabular-nums">{row.hadir}</td>
                    <td className="py-2.5 px-4 text-center font-mono font-semibold text-sky-700 tabular-nums">{row.sakit}</td>
                    <td className="py-2.5 px-4 text-center font-mono font-semibold text-amber-700 tabular-nums">{row.ijin}</td>
                    <td className="py-2.5 px-4 text-center font-mono font-semibold text-rose-700 tabular-nums">{row.alpha}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Signature Preview Block */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between gap-6 text-xs text-slate-700 px-2">
            <div>
              <p>Mengetahui,</p>
              <p className="font-semibold">Kepala Sekolah {database.schoolProfile.namaSekolah}</p>
              <p className="mt-8 font-bold text-slate-900">{database.schoolProfile.namaKepalaSekolah}</p>
              <p className="font-mono text-[11px] text-slate-500">NUPTK. {database.schoolProfile.nuptk || '-'}</p>
            </div>
            <div className="sm:text-right">
              <p>Wali Kelas {rekapKelas},</p>
              <p className="mt-10 font-bold text-slate-900">{session.fullName}</p>
            </div>
          </div>
        </div>
      )}

      {/* --- MENU CETAK RAPOR (HANYA WALI KELAS) --- */}
      {activeTab === 'cetak_rapor' && isWaliKelas && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Cetak Rapor Siswa
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekap nilai keseluruhan seluruh guru mata pelajaran untuk kelas yang Anda ampu.
              </p>
            </div>
            {selectedRaporStudent && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRaporPreview(true)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  <span>Print Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportRaporPdf({
                      school: database.schoolProfile,
                      student: selectedRaporStudent,
                      tahunPelajaran: raporTahun,
                      semester: raporSemester,
                      waliKelas: raporWaliName,
                      grades: selectedRaporGrades,
                      attendanceSummary: selectedRaporAttendance,
                    })
                  }
                  className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportRaporStudentToXlsx({
                      school: database.schoolProfile,
                      student: selectedRaporStudent,
                      tahunPelajaran: raporTahun,
                      semester: raporSemester,
                      waliKelas: raporWaliName,
                      grades: selectedRaporGrades,
                      attendanceSummary: selectedRaporAttendance,
                    })
                  }
                  className="px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-medium flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Download XLSX</span>
                </button>
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Kelas Ampuan</label>
              <select
                value={raporKelas}
                onChange={(e) => setRaporKelas(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono"
              >
                {myHomerooms.map((h) => (
                  <option key={h.id} value={h.kelas}>Kelas {h.kelas}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nama Siswa</label>
              <select
                value={raporStudentId}
                onChange={(e) => setRaporStudentId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
              >
                {raporStudents.map((s) => (
                  <option key={s.id} value={s.id}>{s.namaSiswa}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Tahun Pelajaran</label>
              <select
                value={raporTahun}
                onChange={(e) => setRaporTahun(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono"
              >
                <option value="2024/2025">2024/2025</option>
                <option value="2025/2026">2025/2026</option>
                <option value="2026/2027">2026/2027</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Semester</label>
              <select
                value={raporSemester}
                onChange={(e) => setRaporSemester(e.target.value as 'Ganjil' | 'Genap')}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>

          {selectedRaporStudent && (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4 w-12">No</th>
                      <th className="py-3 px-4">Mata Pelajaran</th>
                      <th className="py-3 px-4">Guru Mapel</th>
                      <th className="py-3 px-4 w-28">Nilai Akhir</th>
                      <th className="py-3 px-4">Capaian Kompetensi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedRaporGrades.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                          Belum ada nilai mata pelajaran yang dihitung oleh guru mapel untuk {selectedRaporStudent.namaSiswa}.
                        </td>
                      </tr>
                    ) : (
                      selectedRaporGrades.map((g, idx) => (
                        <tr key={g.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                          <td className="py-3 px-4 font-medium text-slate-800">{g.pelajaran}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">{g.namaGuru}</td>
                          <td className="py-3 px-4 font-mono font-bold text-teal-800 tabular-nums">
                            {g.nilaiAkhir ?? '-'}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">{g.capaianAkhir || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between gap-6 text-xs text-slate-700 px-2">
                <div>
                  <p>Mengetahui,</p>
                  <p className="font-semibold">Kepala Sekolah {database.schoolProfile.namaSekolah}</p>
                  <p className="mt-8 font-bold text-slate-900">{database.schoolProfile.namaKepalaSekolah}</p>
                  <p className="font-mono text-[11px] text-slate-500">NUPTK. {database.schoolProfile.nuptk || '-'}</p>
                </div>
                <div className="sm:text-right">
                  <p>Wali Kelas {raporKelas},</p>
                  <p className="mt-10 font-bold text-slate-900">{raporWaliName}</p>
                </div>
              </div>
            </div>
          )}

          {/* Print Preview Modal */}
          {showRaporPreview && selectedRaporStudent && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full p-8 space-y-6 shadow-xl my-8">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4 no-print">
                  <h3 className="font-display font-bold text-slate-900">Print Preview Rapor Siswa</h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Cetak Halaman</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRaporPreview(false)}
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Printable Rapor Sheet */}
                <div className="space-y-6 text-slate-900">
                  <div className="flex items-center gap-4 border-b-2 border-slate-800 pb-4">
                    <img
                      src={database.schoolProfile.logoUrl}
                      alt="Logo Sekolah"
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 object-contain"
                    />
                    <div className="flex-1 text-center">
                      <h2 className="font-display text-lg font-bold uppercase">
                        {database.schoolProfile.namaSekolah}
                      </h2>
                      <p className="text-xs text-slate-600">
                        {database.schoolProfile.alamatSekolah} · Kode Pos {database.schoolProfile.kodePos} · Telp {database.schoolProfile.telp}
                      </p>
                      <p className="text-xs text-slate-600 font-mono">
                        NPSN: {database.schoolProfile.npsn} · Akreditasi: {database.schoolProfile.akreditasi} · {database.schoolProfile.kurikulum}
                      </p>
                    </div>
                  </div>

                  <div className="text-center">
                    <h3 className="font-display font-bold text-base uppercase">
                      Laporan Hasil Belajar Siswa (Rapor)
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p>Nama Siswa: <strong>{selectedRaporStudent.namaSiswa}</strong></p>
                      <p>Jenis Kelamin: {selectedRaporStudent.jenisKelamin}</p>
                    </div>
                    <div>
                      <p>Kelas / Rombel: <strong className="font-mono">{selectedRaporStudent.kelas}</strong></p>
                      <p>Tahun / Semester: <span className="font-mono">{raporTahun}</span> ({raporSemester})</p>
                    </div>
                  </div>

                  <table className="w-full border-collapse border border-slate-400 text-xs">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-400 py-2 px-2 w-10 text-center">No</th>
                        <th className="border border-slate-400 py-2 px-3 text-left">Mata Pelajaran</th>
                        <th className="border border-slate-400 py-2 px-2 w-20 text-center">Nilai Akhir</th>
                        <th className="border border-slate-400 py-2 px-3 text-left">Capaian Kompetensi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedRaporGrades.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="border border-slate-400 py-4 text-center text-slate-500">
                            Belum ada nilai mata pelajaran tersimpan.
                          </td>
                        </tr>
                      ) : (
                        selectedRaporGrades.map((g, idx) => (
                          <tr key={g.id}>
                            <td className="border border-slate-400 py-2 px-2 text-center font-mono">{idx + 1}</td>
                            <td className="border border-slate-400 py-2 px-3 font-medium">
                              {g.pelajaran}
                              <span className="block text-[10px] text-slate-500">{g.namaGuru}</span>
                            </td>
                            <td className="border border-slate-400 py-2 px-2 text-center font-mono font-bold">
                              {g.nilaiAkhir ?? '-'}
                            </td>
                            <td className="border border-slate-400 py-2 px-3">{g.capaianAkhir || '-'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>

                  <table className="w-72 border-collapse border border-slate-400 text-xs">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-400 py-1.5 px-3 text-left" colSpan={2}>
                          Ketidakhadiran
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-400 py-1 px-3">Hadir</td>
                        <td className="border border-slate-400 py-1 px-3 font-mono">{selectedRaporAttendance.hadir} hari</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-400 py-1 px-3">Sakit</td>
                        <td className="border border-slate-400 py-1 px-3 font-mono">{selectedRaporAttendance.sakit} hari</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-400 py-1 px-3">Ijin</td>
                        <td className="border border-slate-400 py-1 px-3 font-mono">{selectedRaporAttendance.ijin} hari</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-400 py-1 px-3">Tanpa Keterangan (Alpha)</td>
                        <td className="border border-slate-400 py-1 px-3 font-mono">{selectedRaporAttendance.alpha} hari</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="pt-6 flex justify-between text-xs">
                    <div>
                      <p>Mengetahui,</p>
                      <p>Kepala Sekolah</p>
                      <p className="mt-12 font-bold">{database.schoolProfile.namaKepalaSekolah}</p>
                      <p className="font-mono">NUPTK. {database.schoolProfile.nuptk || '-'}</p>
                    </div>
                    <div className="text-right">
                      <p>Wali Kelas {selectedRaporStudent.kelas},</p>
                      <p className="mt-14 font-bold">{raporWaliName}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
