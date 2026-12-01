import {
  Check,
  Code2,
  Copy,
  Download,
  Globe,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import type {
  AppDatabase,
  HomeroomAssignment,
  SchoolProfile,
  Student,
  Teacher,
  TeacherSubjectAssignment,
  UserSession,
} from '../types';
import {
  exportStudentsToXlsx,
  exportTeachersToXlsx,
  parseStudentsXlsx,
  parseTeachersXlsx,
} from '../utils/exportHelpers';
import { DashboardOverview } from './DashboardOverview';
import { PWAInstallSection } from './PWAInstallSection';
import { ToastNotification, type ToastNotice } from './ToastNotification';

export type AdminTab =
  | 'dashboard'
  | 'siswa'
  | 'guru'
  | 'guru_mapel'
  | 'wali_kelas'
  | 'setting_profil';

interface AdminModuleProps {
  activeTab: AdminTab;
  session: UserSession;
  database: AppDatabase;
  onDatabaseUpdate: (nextDb: AppDatabase) => void;
}

export function AdminModule({
  activeTab,
  session,
  database,
  onDatabaseUpdate,
}: AdminModuleProps) {
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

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

  // --- MENU SISWA STATE ---
  const [showSiswaForm, setShowSiswaForm] = useState(false);
  const [editingSiswaId, setEditingSiswaId] = useState<string | null>(null);
  const [siswaNama, setSiswaNama] = useState('');
  const [siswaJK, setSiswaJK] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [siswaTingkat, setSiswaTingkat] = useState<'7' | '8' | '9'>('7');
  const [siswaRombel, setSiswaRombel] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [siswaFilter, setSiswaFilter] = useState('');
  const siswaFileInputRef = useRef<HTMLInputElement>(null);

  const resetSiswaForm = () => {
    setShowSiswaForm(false);
    setEditingSiswaId(null);
    setSiswaNama('');
    setSiswaJK('Laki-laki');
    setSiswaTingkat('7');
    setSiswaRombel('A');
  };

  const handleSaveSiswa = async (e: FormEvent) => {
    e.preventDefault();
    if (!siswaNama.trim()) {
      notify('error', 'Nama siswa wajib diisi.');
      return;
    }
    const url = editingSiswaId
      ? `/api/admin/students/${editingSiswaId}`
      : '/api/admin/students';
    const method = editingSiswaId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: authHeaders,
      body: JSON.stringify({
        namaSiswa: siswaNama.trim(),
        jenisKelamin: siswaJK,
        tingkat: siswaTingkat,
        rombel: siswaRombel,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify('error', data.error || 'Gagal menyimpan data siswa.');
      return;
    }
    onDatabaseUpdate(data);
    notify('success', editingSiswaId ? 'Data siswa berhasil diperbarui.' : 'Siswa berhasil ditambahkan.');
    resetSiswaForm();
  };

  const handleEditSiswa = (s: Student) => {
    setEditingSiswaId(s.id);
    setSiswaNama(s.namaSiswa);
    setSiswaJK(s.jenisKelamin);
    setSiswaTingkat(s.tingkat);
    setSiswaRombel(s.rombel);
    setShowSiswaForm(true);
  };

  const handleDeleteSiswa = (s: Student) => {
    setConfirmModal({
      title: 'Hapus Data Siswa',
      message: `Hapus siswa "${s.namaSiswa}" (${s.kelas}) dari database?`,
      onConfirm: async () => {
        const res = await fetch(`/api/admin/students/${s.id}`, {
          method: 'DELETE',
          headers: authHeaders,
        });
        if (res.ok) {
          onDatabaseUpdate(await res.json());
          notify('success', 'Data siswa dihapus.');
        } else {
          notify('error', 'Gagal menghapus data siswa.');
        }
      },
    });
  };

  const handleDeleteAllSiswa = () => {
    setConfirmModal({
      title: 'Hapus Semua Data Siswa',
      message: 'Seluruh data siswa akan dihapus permanen. Lanjutkan?',
      onConfirm: async () => {
        const res = await fetch('/api/admin/students/all', {
          method: 'DELETE',
          headers: authHeaders,
        });
        if (res.ok) {
          onDatabaseUpdate(await res.json());
          notify('success', 'Seluruh data siswa telah dihapus.');
        } else {
          notify('error', 'Gagal menghapus seluruh data siswa.');
        }
      },
    });
  };

  const handleImportSiswa = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseStudentsXlsx(file);
      if (rows.length === 0) {
        notify('error', 'File XLSX tidak memiliki baris siswa yang valid.');
        return;
      }
      const res = await fetch('/api/admin/students/import', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ rows }),
      });
      const data = await res.json();
      if (res.ok) {
        onDatabaseUpdate(data.database);
        notify('success', `${data.importedCount} data siswa berhasil diimpor dari XLSX.`);
      } else {
        notify('error', data.error || 'Gagal mengimpor file XLSX.');
      }
    } catch {
      notify('error', 'Format file XLSX siswa tidak valid.');
    } finally {
      e.target.value = '';
    }
  };

  // --- MENU GURU STATE ---
  const [showGuruForm, setShowGuruForm] = useState(false);
  const [editingGuruId, setEditingGuruId] = useState<string | null>(null);
  const [guruNama, setGuruNama] = useState('');
  const [guruJK, setGuruJK] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [guruMapelText, setGuruMapelText] = useState('');
  const [guruFilter, setGuruFilter] = useState('');
  const guruFileInputRef = useRef<HTMLInputElement>(null);

  const resetGuruForm = () => {
    setShowGuruForm(false);
    setEditingGuruId(null);
    setGuruNama('');
    setGuruJK('Laki-laki');
    setGuruMapelText('');
  };

  const handleSaveGuru = async (e: FormEvent) => {
    e.preventDefault();
    if (!guruNama.trim() || !guruMapelText.trim()) {
      notify('error', 'Nama guru dan mata pelajaran wajib diisi.');
      return;
    }
    const url = editingGuruId ? `/api/admin/teachers/${editingGuruId}` : '/api/admin/teachers';
    const method = editingGuruId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: authHeaders,
      body: JSON.stringify({
        namaGuru: guruNama.trim(),
        jenisKelamin: guruJK,
        guruMapel: guruMapelText.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify('error', data.error || 'Gagal menyimpan data guru.');
      return;
    }
    onDatabaseUpdate(data);
    notify('success', editingGuruId ? 'Data guru berhasil diperbarui.' : 'Guru berhasil ditambahkan.');
    resetGuruForm();
  };

  const handleEditGuru = (t: Teacher) => {
    setEditingGuruId(t.id);
    setGuruNama(t.namaGuru);
    setGuruJK(t.jenisKelamin);
    setGuruMapelText(t.guruMapel);
    setShowGuruForm(true);
  };

  const handleDeleteGuru = (t: Teacher) => {
    setConfirmModal({
      title: 'Hapus Data Guru',
      message: `Hapus guru "${t.namaGuru}" dari daftar?`,
      onConfirm: async () => {
        const res = await fetch(`/api/admin/teachers/${t.id}`, {
          method: 'DELETE',
          headers: authHeaders,
        });
        if (res.ok) {
          onDatabaseUpdate(await res.json());
          notify('success', 'Data guru dihapus.');
        } else {
          notify('error', 'Gagal menghapus data guru.');
        }
      },
    });
  };

  const handleDeleteAllGuru = () => {
    setConfirmModal({
      title: 'Hapus Semua Data Guru',
      message: 'Seluruh data guru akan dihapus permanen. Lanjutkan?',
      onConfirm: async () => {
        const res = await fetch('/api/admin/teachers/all', {
          method: 'DELETE',
          headers: authHeaders,
        });
        if (res.ok) {
          onDatabaseUpdate(await res.json());
          notify('success', 'Seluruh data guru telah dihapus.');
        } else {
          notify('error', 'Gagal menghapus seluruh data guru.');
        }
      },
    });
  };

  const handleImportGuru = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseTeachersXlsx(file);
      if (rows.length === 0) {
        notify('error', 'File XLSX tidak memiliki baris guru yang valid.');
        return;
      }
      const res = await fetch('/api/admin/teachers/import', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ rows }),
      });
      const data = await res.json();
      if (res.ok) {
        onDatabaseUpdate(data.database);
        notify('success', `${data.importedCount} data guru berhasil diimpor dari XLSX.`);
      } else {
        notify('error', data.error || 'Gagal mengimpor file XLSX.');
      }
    } catch {
      notify('error', 'Format file XLSX guru tidak valid.');
    } finally {
      e.target.value = '';
    }
  };

  // --- MENU GURU MATA PELAJARAN STATE ---
  const [kodeMapel, setKodeMapel] = useState('');
  const [namaPelajaran, setNamaPelajaran] = useState('');
  const [newClassTingkat, setNewClassTingkat] = useState<'7' | '8' | '9'>('7');
  const [newClassRombel, setNewClassRombel] = useState<'A' | 'B' | 'C' | 'D'>('A');

  const [editingTsId, setEditingTsId] = useState<string | null>(null);
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [assignKelas, setAssignKelas] = useState('');
  const [assignKurikulum, setAssignKurikulum] = useState(database.schoolProfile.kurikulum);
  const [assignTugasTambahan, setAssignTugasTambahan] = useState('');

  const handleAddSubject = async (e: FormEvent) => {
    e.preventDefault();
    if (!kodeMapel.trim() || !namaPelajaran.trim()) {
      notify('error', 'Kode mapel dan pelajaran wajib diisi.');
      return;
    }
    const res = await fetch('/api/admin/subjects', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ kodeMapel: kodeMapel.trim(), pelajaran: namaPelajaran.trim() }),
    });
    const data = await res.json();
    if (res.ok) {
      onDatabaseUpdate(data);
      setKodeMapel('');
      setNamaPelajaran('');
      notify('success', 'Mata pelajaran ditambahkan.');
    } else {
      notify('error', data.error || 'Gagal menambahkan mata pelajaran.');
    }
  };

  const handleDeleteSubject = async (id: string) => {
    const res = await fetch(`/api/admin/subjects/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      onDatabaseUpdate(await res.json());
      notify('success', 'Mata pelajaran dihapus.');
    } else {
      notify('error', 'Gagal menghapus mata pelajaran.');
    }
  };

  const handleDeleteAllSubjects = () => {
    setConfirmModal({
      title: 'Hapus Semua Data Mata Pelajaran',
      message: 'Seluruh data mata pelajaran akan dihapus permanen. Lanjutkan?',
      onConfirm: async () => {
        const res = await fetch('/api/admin/subjects/all', {
          method: 'DELETE',
          headers: authHeaders,
        });
        if (res.ok) {
          onDatabaseUpdate(await res.json());
          notify('success', 'Seluruh data mata pelajaran telah dihapus.');
        } else {
          notify('error', 'Gagal menghapus seluruh mata pelajaran.');
        }
      },
    });
  };

  const handleAddClassRoom = async (tingkat: '7' | '8' | '9', rombel: 'A' | 'B' | 'C' | 'D') => {
    const res = await fetch('/api/admin/classes', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ tingkat, rombel, kodeKelas: `${tingkat}${rombel}` }),
    });
    const data = await res.json();
    if (res.ok) {
      onDatabaseUpdate(data);
      notify('success', `Kelas ${tingkat}${rombel} ditambahkan.`);
    } else {
      notify('error', data.error || 'Gagal menambahkan kelas.');
    }
  };

  const handleDeleteClassRoom = async (id: string) => {
    const res = await fetch(`/api/admin/classes/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      onDatabaseUpdate(await res.json());
      notify('success', 'Data kelas dihapus.');
    } else {
      notify('error', 'Gagal menghapus data kelas.');
    }
  };

  const handleDeleteAllClasses = () => {
    setConfirmModal({
      title: 'Hapus Semua Data Kelas & Rombel',
      message: 'Seluruh data kelas dan rombel akan dihapus permanen. Lanjutkan?',
      onConfirm: async () => {
        const res = await fetch('/api/admin/classes/all', {
          method: 'DELETE',
          headers: authHeaders,
        });
        if (res.ok) {
          onDatabaseUpdate(await res.json());
          notify('success', 'Seluruh data kelas dan rombel telah dihapus.');
        } else {
          notify('error', 'Gagal menghapus seluruh data kelas.');
        }
      },
    });
  };

  const handleSaveTeacherSubject = async (e: FormEvent) => {
    e.preventDefault();
    if (!assignTeacherId || !assignSubjectId || !assignKelas) {
      notify('error', 'Pilih Guru, Mata Pelajaran, dan Kelas.');
      return;
    }
    const url = editingTsId
      ? `/api/admin/teacher-subjects/${editingTsId}`
      : '/api/admin/teacher-subjects';
    const method = editingTsId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: authHeaders,
      body: JSON.stringify({
        teacherId: assignTeacherId,
        subjectId: assignSubjectId,
        kelas: assignKelas,
        kurikulum: assignKurikulum || database.schoolProfile.kurikulum,
        tugasTambahan: assignTugasTambahan.trim() || '-',
      }),
    });
    const data = await res.json();
    if (res.ok) {
      onDatabaseUpdate(data);
      setEditingTsId(null);
      setAssignTugasTambahan('');
      notify('success', 'Data Guru Mata Pelajaran berhasil disimpan.');
    } else {
      notify('error', data.error || 'Gagal menyimpan penugasan.');
    }
  };

  const handleEditTeacherSubject = (item: TeacherSubjectAssignment) => {
    setEditingTsId(item.id);
    setAssignTeacherId(item.teacherId);
    setAssignSubjectId(item.subjectId);
    setAssignKelas(item.kelas);
    setAssignKurikulum(item.kurikulum);
    setAssignTugasTambahan(item.tugasTambahan);
  };

  const handleDeleteTeacherSubject = async (id: string) => {
    const res = await fetch(`/api/admin/teacher-subjects/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      onDatabaseUpdate(await res.json());
      notify('success', 'Penugasan guru mapel dihapus.');
    } else {
      notify('error', 'Gagal menghapus penugasan guru mapel.');
    }
  };

  const handleDeleteAllTeacherSubjects = () => {
    setConfirmModal({
      title: 'Hapus Semua Penugasan Guru Mata Pelajaran',
      message: 'Seluruh data penugasan guru mata pelajaran akan dihapus permanen. Lanjutkan?',
      onConfirm: async () => {
        const res = await fetch('/api/admin/teacher-subjects/all', {
          method: 'DELETE',
          headers: authHeaders,
        });
        if (res.ok) {
          onDatabaseUpdate(await res.json());
          notify('success', 'Seluruh data penugasan guru mata pelajaran telah dihapus.');
        } else {
          notify('error', 'Gagal menghapus seluruh penugasan guru mapel.');
        }
      },
    });
  };

  // --- MENU WALI KELAS STATE ---
  const [wkTingkat, setWkTingkat] = useState<'7' | '8' | '9'>('7');
  const [wkRombel, setWkRombel] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [wkQuickGuruNama, setWkQuickGuruNama] = useState('');
  const [wkQuickGuruJK, setWkQuickGuruJK] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [wkQuickGuruMapel, setWkQuickGuruMapel] = useState('');
  const [wkSelectedClass, setWkSelectedClass] = useState('');
  const [wkSelectedTeacherId, setWkSelectedTeacherId] = useState('');
  const [editingWkId, setEditingWkId] = useState<string | null>(null);

  const handleQuickAddTeacherInWk = async (e: FormEvent) => {
    e.preventDefault();
    if (!wkQuickGuruNama.trim()) {
      notify('error', 'Nama guru wajib diisi.');
      return;
    }
    const res = await fetch('/api/admin/teachers', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        namaGuru: wkQuickGuruNama.trim(),
        jenisKelamin: wkQuickGuruJK,
        guruMapel: wkQuickGuruMapel.trim() || 'Wali Kelas',
      }),
    });
    const data = await res.json();
    if (res.ok) {
      onDatabaseUpdate(data);
      setWkQuickGuruNama('');
      setWkQuickGuruMapel('');
      notify('success', 'Nama guru berhasil ditambahkan.');
    } else {
      notify('error', data.error || 'Gagal menambah guru.');
    }
  };

  const handleSaveHomeroom = async (e: FormEvent) => {
    e.preventDefault();
    if (!wkSelectedClass || !wkSelectedTeacherId) {
      notify('error', 'Pilih Kelas/Rombel dan Nama Guru.');
      return;
    }
    const url = editingWkId ? `/api/admin/homerooms/${editingWkId}` : '/api/admin/homerooms';
    const method = editingWkId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: authHeaders,
      body: JSON.stringify({
        kelas: wkSelectedClass,
        rombel: wkSelectedClass.slice(-1),
        teacherId: wkSelectedTeacherId,
        tugasTambahan: `Wali Kelas ${wkSelectedClass}`,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      onDatabaseUpdate(data);
      setEditingWkId(null);
      notify('success', 'Data Wali Kelas berhasil disimpan.');
    } else {
      notify('error', data.error || 'Gagal menyimpan Wali Kelas.');
    }
  };

  const handleEditHomeroom = (h: HomeroomAssignment) => {
    setEditingWkId(h.id);
    setWkSelectedClass(h.kelas);
    setWkSelectedTeacherId(h.teacherId);
  };

  const handleDeleteHomeroom = async (id: string) => {
    const res = await fetch(`/api/admin/homerooms/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      onDatabaseUpdate(await res.json());
      notify('success', 'Data wali kelas dihapus.');
    } else {
      notify('error', 'Gagal menghapus data wali kelas.');
    }
  };

  // --- MENU SETTING PROFIL STATE ---
  const [profilForm, setProfilForm] = useState<SchoolProfile>(database.schoolProfile);
  const [savingProfil, setSavingProfil] = useState(false);
  const [gasSource, setGasSource] = useState<{ codeGs: string; gasIndexHtml: string; updatedAt?: string } | null>(null);
  const [loadingGas, setLoadingGas] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setProfilForm(database.schoolProfile);
  }, [database.schoolProfile]);

  // --- INTEGRASI OTOMATIS VERCEL <-> GOOGLE SPREADSHEET ---
  const [gasUrlInput, setGasUrlInput] = useState<string>(
    database.sheetIntegration?.gasWebAppUrl || import.meta.env.VITE_GAS_API_URL || ''
  );
  const [gasTokenInput, setGasTokenInput] = useState<string>('');
  const [vercelUrlInput, setVercelUrlInput] = useState<string>(
    database.sheetIntegration?.vercelAppUrl || import.meta.env.VITE_VERCEL_APP_URL || ''
  );
  const [integrationBusy, setIntegrationBusy] = useState<boolean>(false);

  useEffect(() => {
    if (database.sheetIntegration?.gasWebAppUrl) {
      setGasUrlInput(database.sheetIntegration.gasWebAppUrl);
    }
    if (database.sheetIntegration?.vercelAppUrl) {
      setVercelUrlInput(database.sheetIntegration.vercelAppUrl);
    }
  }, [database.sheetIntegration?.gasWebAppUrl, database.sheetIntegration?.vercelAppUrl]);

  useEffect(() => {
    if (activeTab !== 'setting_profil') return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/data', {
          headers: { Authorization: `Bearer ${session.token}` },
          cache: 'no-store',
        });
        if (!cancelled && res.ok) {
          onDatabaseUpdate(await res.json());
        }
      } catch {
        // Ignore transient network errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const handleDetectActiveUrl = () => {
    setVercelUrlInput(window.location.origin);
    notify('success', `URL aktif terdeteksi: ${window.location.origin}`);
  };

  const handleSaveAndTestIntegration = async (e: FormEvent) => {
    e.preventDefault();
    setIntegrationBusy(true);
    try {
      const res = await fetch('/api/admin/sheet-integration', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          gasWebAppUrl: gasUrlInput.trim(),
          vercelAppUrl: vercelUrlInput.trim(),
          securityToken: gasTokenInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('error', data.error || 'Gagal menyimpan konfigurasi URL.');
        return;
      }
      if (data.database) {
        onDatabaseUpdate(data.database);
      }
      setGasTokenInput('');
      notify(data.ok ? 'success' : 'error', data.message || 'Konfigurasi diperbarui.');
    } catch {
      notify('error', 'Terjadi kesalahan saat menguji koneksi ke Google Apps Script.');
    } finally {
      setIntegrationBusy(false);
    }
  };

  const handleSyncToSheet = async () => {
    setIntegrationBusy(true);
    try {
      const res = await fetch('/api/admin/sheet-integration/sync', {
        method: 'POST',
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) {
        notify('error', data.error || 'Gagal menyinkronkan ke Google Sheet.');
        return;
      }
      if (data.database) {
        onDatabaseUpdate(data.database);
      }
      notify('success', data.message || 'Data tersinkron ke Google Sheet.');
    } catch {
      notify('error', 'Gagal menghubungi server saat sinkronisasi.');
    } finally {
      setIntegrationBusy(false);
    }
  };

  const vercelEnvSnippet = `VITE_GAS_API_URL=${gasUrlInput.trim() || 'https://script.google.com/macros/s/AKfycb.../exec'}\nVITE_VERCEL_APP_URL=${vercelUrlInput.trim() || 'https://nama-aplikasi-sekolah.vercel.app'}`;

  const handleLogoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      notify('error', 'Format logo harus JPEG, JPG, PNG, atau WEBP.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const maxDim = 512;
        if (img.naturalWidth <= maxDim && img.naturalHeight <= maxDim && rawDataUrl.length <= 1_500_000) {
          setProfilForm((prev) => ({ ...prev, logoUrl: rawDataUrl }));
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setProfilForm((prev) => ({ ...prev, logoUrl: rawDataUrl }));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const compressed = canvas.toDataURL(outputMime, outputMime === 'image/jpeg' ? 0.9 : undefined);
        setProfilForm((prev) => ({ ...prev, logoUrl: compressed }));
      };
      img.onerror = () => {
        setProfilForm((prev) => ({ ...prev, logoUrl: rawDataUrl }));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfil = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfil(true);
    try {
      const res = await fetch('/api/admin/school-profile', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(profilForm),
      });
      const data = await res.json();
      if (res.ok) {
        onDatabaseUpdate(data);
        setProfilForm(data.schoolProfile);
        notify('success', 'Profil sekolah & logo tersimpan. Tampilan Login, Sidebar, dan favicon.ico diperbarui.');
      } else {
        notify('error', data.error || 'Gagal menyimpan profil sekolah.');
      }
    } catch {
      notify('error', 'Gagal menyimpan profil sekolah. Pastikan ukuran gambar tidak terlalu besar.');
    } finally {
      setSavingProfil(false);
    }
  };

  const handleLoadGasFiles = async () => {
    setLoadingGas(true);
    try {
      const res = await fetch('/api/gas-files', { headers: authHeaders, cache: 'no-store' });
      if (res.ok) {
        setGasSource(await res.json());
        notify('success', 'Skrip Code.gs & Index.html versi terbaru berhasil dimuat.');
      } else {
        notify('error', 'Gagal memuat skrip Code.gs & Index.html.');
      }
    } catch {
      notify('error', 'Gagal menghubungi server untuk memuat skrip.');
    } finally {
      setLoadingGas(false);
    }
  };

  const downloadTextFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Filtered lists (already sorted alphabetically from server, reinforce sort here)
  const filteredStudents = database.students
    .filter((s) => s.namaSiswa.toLowerCase().includes(siswaFilter.toLowerCase()))
    .sort((a, b) => a.namaSiswa.localeCompare(b.namaSiswa, 'id'));

  const filteredTeachers = database.teachers
    .filter((t) => t.namaGuru.toLowerCase().includes(guruFilter.toLowerCase()))
    .sort((a, b) => a.namaGuru.localeCompare(b.namaGuru, 'id'));

  return (
    <div className="space-y-6">
      <ToastNotification notice={notice} onClose={() => setNotice(null)} />

      {activeTab === 'dashboard' && (
        <DashboardOverview session={session} database={database} />
      )}

      {activeTab === 'siswa' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h1 className="font-display text-xl font-bold text-slate-900">Data Siswa</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola siswa kelas 7, 8, dan 9 (Rombel A–D). Data otomatis diurutkan sesuai abjad.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetSiswaForm();
                    setShowSiswaForm(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Siswa</span>
                </button>
                {showSiswaForm && (
                  <button
                    type="button"
                    onClick={resetSiswaForm}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium whitespace-nowrap"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => exportStudentsToXlsx(filteredStudents)}
                  className="px-3.5 py-2 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100/70 text-teal-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Export XLSX</span>
                </button>
                <button
                  type="button"
                  onClick={() => siswaFileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 text-sky-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  <span>Import XLSX</span>
                </button>
                <input
                  ref={siswaFileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleImportSiswa}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleDeleteAllSiswa}
                  className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus Semua Data</span>
                </button>
              </div>
            </div>

            {showSiswaForm && (
              <form
                onSubmit={handleSaveSiswa}
                className="p-5 rounded-xl bg-[#F7FAF9] border border-teal-200/70 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
              >
                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Nama Siswa
                  </label>
                  <input
                    type="text"
                    value={siswaNama}
                    onChange={(e) => setSiswaNama(e.target.value)}
                    placeholder="Masukkan nama lengkap siswa"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Jenis Kelamin
                  </label>
                  <select
                    value={siswaJK}
                    onChange={(e) => setSiswaJK(e.target.value as 'Laki-laki' | 'Perempuan')}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-teal-500"
                  >
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Kelas
                  </label>
                  <select
                    value={siswaTingkat}
                    onChange={(e) => setSiswaTingkat(e.target.value as '7' | '8' | '9')}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-teal-500"
                  >
                    <option value="7">Kelas 7</option>
                    <option value="8">Kelas 8</option>
                    <option value="9">Kelas 9</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Rombel
                  </label>
                  <select
                    value={siswaRombel}
                    onChange={(e) => setSiswaRombel(e.target.value as 'A' | 'B' | 'C' | 'D')}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-teal-500"
                  >
                    <option value="A">Rombel A</option>
                    <option value="B">Rombel B</option>
                    <option value="C">Rombel C</option>
                    <option value="D">Rombel D</option>
                  </select>
                </div>
                <div className="md:col-span-12 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetSiswaForm}
                    className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                  >
                    {editingSiswaId ? 'Simpan Perubahan' : 'Simpan Siswa'}
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative max-w-sm w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={siswaFilter}
                  onChange={(e) => setSiswaFilter(e.target.value)}
                  placeholder="Filter nama siswa..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-teal-500"
                />
              </div>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                Menampilkan {filteredStudents.length} dari {database.students.length} siswa
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 w-14">No</th>
                    <th className="py-3 px-4">Nama Siswa</th>
                    <th className="py-3 px-4">Jenis Kelamin</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500 text-xs">
                        Belum ada data siswa yang cocok. Klik Tambah Siswa atau Import XLSX.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s, idx) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-800">{s.namaSiswa}</td>
                        <td className="py-2.5 px-4 text-slate-600">{s.jenisKelamin}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-700">{s.kelas}</td>
                        <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEditSiswa(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSiswa(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'guru' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">Data Guru</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar tenaga pendidik. Nama guru otomatis tersortir sesuai abjad.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetGuruForm();
                  setShowGuruForm(true);
                }}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Guru</span>
              </button>
              {showGuruForm && (
                <button
                  type="button"
                  onClick={resetGuruForm}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium whitespace-nowrap"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={() => exportTeachersToXlsx(filteredTeachers)}
                className="px-3.5 py-2 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100/70 text-teal-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Export XLSX</span>
              </button>
              <button
                type="button"
                onClick={() => guruFileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 text-sky-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                <span>Import XLSX</span>
              </button>
              <input
                ref={guruFileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleImportGuru}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleDeleteAllGuru}
                className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus Semua Data</span>
              </button>
            </div>
          </div>

          {showGuruForm && (
            <form
              onSubmit={handleSaveGuru}
              className="p-5 rounded-xl bg-[#F7FAF9] border border-teal-200/70 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
            >
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Nama Guru
                </label>
                <input
                  type="text"
                  value={guruNama}
                  onChange={(e) => setGuruNama(e.target.value)}
                  placeholder="Contoh: Siti Rahayu, S.Pd."
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-teal-500"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Jenis Kelamin
                </label>
                <select
                  value={guruJK}
                  onChange={(e) => setGuruJK(e.target.value as 'Laki-laki' | 'Perempuan')}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-teal-500"
                >
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Guru Mata Pelajaran
                </label>
                <input
                  type="text"
                  value={guruMapelText}
                  onChange={(e) => setGuruMapelText(e.target.value)}
                  placeholder="Contoh: Matematika"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-teal-500"
                />
              </div>
              <div className="md:col-span-12 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={resetGuruForm}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                >
                  {editingGuruId ? 'Simpan Perubahan' : 'Simpan Guru'}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={guruFilter}
                onChange={(e) => setGuruFilter(e.target.value)}
                placeholder="Filter nama guru..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-teal-500"
              />
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Menampilkan {filteredTeachers.length} dari {database.teachers.length} guru
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-14">No</th>
                  <th className="py-3 px-4">Nama Guru</th>
                  <th className="py-3 px-4">Jenis Kelamin</th>
                  <th className="py-3 px-4">Guru Mata Pelajaran</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500 text-xs">
                      Belum ada data guru. Klik Tambah Guru atau Import XLSX.
                    </td>
                  </tr>
                ) : (
                  filteredTeachers.map((t, idx) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-800">{t.namaGuru}</td>
                      <td className="py-2.5 px-4 text-slate-600">{t.jenisKelamin}</td>
                      <td className="py-2.5 px-4 text-slate-700">{t.guruMapel}</td>
                      <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleEditGuru(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGuru(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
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

      {activeTab === 'guru_mapel' && (
        <div className="space-y-6">
          {/* 1. Data Mata Pelajaran & Data Kelas */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Data Mata Pelajaran
                </h2>
                <button
                  type="button"
                  onClick={handleDeleteAllSubjects}
                  disabled={database.subjects.length === 0}
                  className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Semua Data</span>
                </button>
              </div>
              <form onSubmit={handleAddSubject} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={kodeMapel}
                  onChange={(e) => setKodeMapel(e.target.value)}
                  placeholder="Kode Mapel (cth: MTK)"
                  className="sm:col-span-4 h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-teal-500"
                />
                <input
                  type="text"
                  value={namaPelajaran}
                  onChange={(e) => setNamaPelajaran(e.target.value)}
                  placeholder="Nama Pelajaran"
                  className="sm:col-span-5 h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-teal-500"
                />
                <button
                  type="submit"
                  className="sm:col-span-3 h-10 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                >
                  Tambah
                </button>
              </form>
              <div className="max-h-56 overflow-y-auto border border-slate-200/80 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Kode</th>
                      <th className="py-2 px-3">Pelajaran</th>
                      <th className="py-2 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {database.subjects.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-6 text-center text-slate-500">
                          Belum ada data mata pelajaran.
                        </td>
                      </tr>
                    ) : (
                      database.subjects.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-700">{s.kodeMapel}</td>
                          <td className="py-2 px-3 text-slate-700">{s.pelajaran}</td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteSubject(s.id)}
                              className="text-rose-600 hover:underline font-medium"
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Data Kelas & Rombel (Terhubung Menu Siswa)
                </h2>
                <button
                  type="button"
                  onClick={handleDeleteAllClasses}
                  disabled={database.classes.length === 0}
                  className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Semua Data</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <select
                  value={newClassTingkat}
                  onChange={(e) => setNewClassTingkat(e.target.value as '7' | '8' | '9')}
                  className="sm:col-span-4 h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-teal-500"
                >
                  <option value="7">Kelas 7</option>
                  <option value="8">Kelas 8</option>
                  <option value="9">Kelas 9</option>
                </select>
                <select
                  value={newClassRombel}
                  onChange={(e) => setNewClassRombel(e.target.value as 'A' | 'B' | 'C' | 'D')}
                  className="sm:col-span-5 h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-teal-500"
                >
                  <option value="A">Rombel A</option>
                  <option value="B">Rombel B</option>
                  <option value="C">Rombel C</option>
                  <option value="D">Rombel D</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleAddClassRoom(newClassTingkat, newClassRombel)}
                  className="sm:col-span-3 h-10 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                >
                  Tambah
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto border border-slate-200/80 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Kelas</th>
                      <th className="py-2 px-3">Rombel</th>
                      <th className="py-2 px-3">Jumlah Siswa</th>
                      <th className="py-2 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {database.classes.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-500">
                          Belum ada data kelas & rombel.
                        </td>
                      </tr>
                    ) : (
                      database.classes.map((c) => {
                        const count = database.students.filter((st) => st.kelas === c.kodeKelas).length;
                        return (
                          <tr key={c.id}>
                            <td className="py-2 px-3 font-mono font-semibold text-slate-700">Kelas {c.tingkat}</td>
                            <td className="py-2 px-3 font-mono text-slate-700">{c.rombel}</td>
                            <td className="py-2 px-3 font-mono text-slate-600 tabular-nums">{count}</td>
                            <td className="py-2 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteClassRoom(c.id)}
                                className="text-rose-600 hover:underline font-medium"
                              >
                                Hapus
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
          </div>

          {/* 2. Assignment Table Guru Mata Pelajaran */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Penugasan Guru Mata Pelajaran
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Otomatis terhubung ke menu Rapor Online pada login Guru yang bersangkutan.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDeleteAllTeacherSubjects}
                disabled={database.teacherSubjects.length === 0}
                className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus Semua Data</span>
              </button>
            </div>

            <form
              onSubmit={handleSaveTeacherSubject}
              className="p-4 rounded-xl bg-[#F7FAF9] border border-teal-200/70 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Guru</label>
                <select
                  value={assignTeacherId}
                  onChange={(e) => setAssignTeacherId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  <option value="">-- Pilih Guru --</option>
                  {database.teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.namaGuru}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">Mata Pelajaran</label>
                <select
                  value={assignSubjectId}
                  onChange={(e) => setAssignSubjectId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  <option value="">-- Pilih Mapel --</option>
                  {database.subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.kodeMapel} - {s.pelajaran}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Kelas & Rombel</label>
                <select
                  value={assignKelas}
                  onChange={(e) => setAssignKelas(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  <option value="">-- Pilih --</option>
                  {database.classes.map((c) => (
                    <option key={c.id} value={c.kodeKelas}>{c.kodeKelas}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Tugas Tambahan</label>
                <input
                  type="text"
                  value={assignTugasTambahan}
                  onChange={(e) => setAssignTugasTambahan(e.target.value)}
                  placeholder="cth: Koordinator"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                />
              </div>
              <div className="md:col-span-2 flex gap-2">
                <button
                  type="submit"
                  className="flex-1 h-10 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                >
                  {editingTsId ? 'Update' : 'Simpan'}
                </button>
                {editingTsId && (
                  <button
                    type="button"
                    onClick={() => setEditingTsId(null)}
                    className="px-3 h-10 rounded-lg border border-slate-200 bg-white text-xs"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>

            <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 w-12">No</th>
                    <th className="py-3 px-4">Nama Guru</th>
                    <th className="py-3 px-4">Jenis Kelamin</th>
                    <th className="py-3 px-4">Guru Mata Pelajaran</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4">Tugas Tambahan</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {database.teacherSubjects.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 text-xs">
                        Belum ada data penugasan guru mata pelajaran.
                      </td>
                    </tr>
                  ) : (
                    [...database.teacherSubjects]
                      .sort((a, b) => a.namaGuru.localeCompare(b.namaGuru, 'id'))
                      .map((item, idx) => (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                          <td className="py-2.5 px-4 font-medium text-slate-800">{item.namaGuru}</td>
                          <td className="py-2.5 px-4 text-slate-600">{item.jenisKelamin}</td>
                          <td className="py-2.5 px-4 text-slate-700">{item.pelajaran} ({item.kodeMapel})</td>
                          <td className="py-2.5 px-4 font-mono text-slate-700">{item.kelas}</td>
                          <td className="py-2.5 px-4 text-slate-600">{item.tugasTambahan}</td>
                          <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleEditTeacherSubject(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-100"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTeacherSubject(item.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'wali_kelas' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Box 1: Data Kelas & Rombel */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Data Kelas dan Rombel
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <select
                  value={wkTingkat}
                  onChange={(e) => setWkTingkat(e.target.value as '7' | '8' | '9')}
                  className="sm:col-span-4 h-10 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="7">Kode Kelas 7</option>
                  <option value="8">Kode Kelas 8</option>
                  <option value="9">Kode Kelas 9</option>
                </select>
                <select
                  value={wkRombel}
                  onChange={(e) => setWkRombel(e.target.value as 'A' | 'B' | 'C' | 'D')}
                  className="sm:col-span-5 h-10 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="A">Rombel A</option>
                  <option value="B">Rombel B</option>
                  <option value="C">Rombel C</option>
                  <option value="D">Rombel D</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleAddClassRoom(wkTingkat, wkRombel)}
                  className="sm:col-span-3 h-10 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                >
                  Tambah
                </button>
              </div>
              <div className="max-h-48 overflow-y-auto border border-slate-200/80 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Kode Kelas</th>
                      <th className="py-2 px-3">Rombel</th>
                      <th className="py-2 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {database.classes.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 px-3 font-mono font-semibold">{c.kodeKelas}</td>
                        <td className="py-2 px-3 font-mono">{c.rombel}</td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteClassRoom(c.id)}
                            className="text-rose-600 hover:underline font-medium"
                          >
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Box 2: Data Nama Guru */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Data Nama Guru
              </h2>
              <form onSubmit={handleQuickAddTeacherInWk} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={wkQuickGuruNama}
                  onChange={(e) => setWkQuickGuruNama(e.target.value)}
                  placeholder="Nama Guru"
                  className="sm:col-span-5 h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
                <select
                  value={wkQuickGuruJK}
                  onChange={(e) => setWkQuickGuruJK(e.target.value as 'Laki-laki' | 'Perempuan')}
                  className="sm:col-span-3 h-10 px-2 rounded-lg border border-slate-200 text-xs"
                >
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
                <input
                  type="text"
                  value={wkQuickGuruMapel}
                  onChange={(e) => setWkQuickGuruMapel(e.target.value)}
                  placeholder="Mapel"
                  className="sm:col-span-2 h-10 px-2 rounded-lg border border-slate-200 text-xs"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 h-10 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                >
                  Tambah
                </button>
              </form>
              <div className="max-h-48 overflow-y-auto border border-slate-200/80 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Nama Guru</th>
                      <th className="py-2 px-3">Mapel</th>
                      <th className="py-2 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {database.teachers.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2 px-3 font-medium text-slate-800">{t.namaGuru}</td>
                        <td className="py-2 px-3 text-slate-600">{t.guruMapel}</td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteGuru(t)}
                            className="text-rose-600 hover:underline font-medium"
                          >
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Penetapan Wali Kelas */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Penetapan Wali Kelas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Guru yang ditetapkan sebagai Wali Kelas otomatis memperoleh menu Absensi, Cetak Absensi, dan Cetak Rapor.
              </p>
            </div>

            <form
              onSubmit={handleSaveHomeroom}
              className="p-4 rounded-xl bg-[#F7FAF9] border border-teal-200/70 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">Kelas & Rombel</label>
                <select
                  value={wkSelectedClass}
                  onChange={(e) => setWkSelectedClass(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  <option value="">-- Pilih Kelas --</option>
                  {database.classes.map((c) => (
                    <option key={c.id} value={c.kodeKelas}>Kelas {c.tingkat} Rombel {c.rombel}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-6">
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Guru Wali Kelas</label>
                <select
                  value={wkSelectedTeacherId}
                  onChange={(e) => setWkSelectedTeacherId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  <option value="">-- Pilih Guru --</option>
                  {database.teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.namaGuru} ({t.guruMapel})</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2 flex gap-2">
                <button
                  type="submit"
                  className="flex-1 h-10 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                >
                  {editingWkId ? 'Update' : 'Simpan'}
                </button>
                {editingWkId && (
                  <button
                    type="button"
                    onClick={() => setEditingWkId(null)}
                    className="px-3 h-10 rounded-lg border border-slate-200 bg-white text-xs"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>

            <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 w-12">No</th>
                    <th className="py-3 px-4">Nama Guru</th>
                    <th className="py-3 px-4">Jenis Kelamin</th>
                    <th className="py-3 px-4">Guru Mata Pelajaran</th>
                    <th className="py-3 px-4">Tugas Tambahan</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...database.homeroomTeachers]
                    .sort((a, b) => a.namaGuru.localeCompare(b.namaGuru, 'id'))
                    .map((h, idx) => (
                      <tr key={h.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-800">{h.namaGuru}</td>
                        <td className="py-2.5 px-4 text-slate-600">{h.jenisKelamin}</td>
                        <td className="py-2.5 px-4 text-slate-700">{h.guruMapel}</td>
                        <td className="py-2.5 px-4 font-medium text-teal-800">{h.tugasTambahan}</td>
                        <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEditHomeroom(h)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHomeroom(h.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'setting_profil' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-6">
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">Setting Profil Sekolah</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Data identitas sekolah dan logo otomatis muncul di halaman Login, Sidebar, Cetak Absensi, dan Cetak Rapor.
              </p>
            </div>

            <form onSubmit={handleSaveProfil} className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-4 flex flex-col items-center justify-center p-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 space-y-4">
                <img
                  src={profilForm.logoUrl}
                  alt="Preview Logo Sekolah"
                  referrerPolicy="no-referrer"
                  className="w-28 h-28 rounded-2xl object-contain bg-white border border-slate-200 p-2"
                />
                <div className="text-center space-y-2">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-teal-400 text-xs font-medium text-slate-700 cursor-pointer">
                    <Upload className="w-4 h-4 text-teal-700" />
                    <span>Upload Logo (JPEG/JPG/PNG)</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Tersimpan otomatis di Login, Sidebar & favicon.ico
                  </p>
                </div>
              </div>

              <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nama Sekolah</label>
                  <input
                    type="text"
                    value={profilForm.namaSekolah}
                    onChange={(e) => setProfilForm({ ...profilForm, namaSekolah: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nama Kepala Sekolah</label>
                  <input
                    type="text"
                    value={profilForm.namaKepalaSekolah}
                    onChange={(e) => setProfilForm({ ...profilForm, namaKepalaSekolah: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">NUPTK Kepala Sekolah</label>
                  <input
                    type="text"
                    value={profilForm.nuptk}
                    onChange={(e) => setProfilForm({ ...profilForm, nuptk: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">NPSN</label>
                  <input
                    type="text"
                    value={profilForm.npsn}
                    onChange={(e) => setProfilForm({ ...profilForm, npsn: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Akreditasi</label>
                  <select
                    value={profilForm.akreditasi}
                    onChange={(e) => setProfilForm({ ...profilForm, akreditasi: e.target.value as 'A' | 'B' | 'C' })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  >
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kurikulum</label>
                  <select
                    value={profilForm.kurikulum}
                    onChange={(e) => setProfilForm({ ...profilForm, kurikulum: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  >
                    <option value="Kurikulum Merdeka">Kurikulum Merdeka</option>
                    <option value="Kurikulum 2013">Kurikulum 2013</option>
                    <option value="KTSP">KTSP</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kode Pos</label>
                  <input
                    type="text"
                    value={profilForm.kodePos}
                    onChange={(e) => setProfilForm({ ...profilForm, kodePos: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Telepon</label>
                  <input
                    type="text"
                    value={profilForm.telp}
                    onChange={(e) => setProfilForm({ ...profilForm, telp: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Alamat Sekolah</label>
                  <input
                    type="text"
                    value={profilForm.alamatSekolah}
                    onChange={(e) => setProfilForm({ ...profilForm, alamatSekolah: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="md:col-span-12 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfil}
                  className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium"
                >
                  {savingProfil ? 'Menyimpan...' : 'Simpan Profil Sekolah'}
                </button>
              </div>
            </form>
          </div>

          {/* Instal Aplikasi PWA (HP & Laptop) */}
          <PWAInstallSection onNotify={notify} />

          {/* Integrasi Otomatis Vercel <-> Google Spreadsheet */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Integrasi Otomatis Vercel ↔ Google Spreadsheet
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Patenkan URL Web App Code.gs (.../exec) dan URL Aplikasi Vercel agar seluruh perangkat otomatis terhubung ke Google Sheets yang sama tanpa mengisi ulang.
                </p>
              </div>
              <div
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap self-start ${
                  database.sheetIntegration?.isConnected
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {database.sheetIntegration?.isConnected
                  ? database.sheetIntegration.lastStatusMessage || 'Terhubung ke Google Spreadsheet'
                  : database.sheetIntegration?.lastStatusMessage || 'Mode Lokal (Belum Terhubung Sheet)'}
              </div>
            </div>

            <form
              onSubmit={handleSaveAndTestIntegration}
              className="p-5 rounded-xl bg-[#F7FAF9] border border-teal-200/70 space-y-4"
            >
              <div className="text-sm font-semibold text-slate-800">
                Konfigurasi URL Paten Lintas Perangkat
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    URL Web App Google Apps Script (.../exec)
                  </label>
                  <input
                    type="url"
                    value={gasUrlInput}
                    onChange={(e) => setGasUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Token Keamanan (Opsional)
                  </label>
                  <input
                    type="password"
                    value={gasTokenInput}
                    onChange={(e) => setGasTokenInput(e.target.value)}
                    placeholder={
                      database.sheetIntegration?.hasSecurityToken
                        ? 'Token tersimpan (isi untuk mengganti)'
                        : 'Kosongkan jika tanpa token'
                    }
                    autoComplete="new-password"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    URL Aplikasi Vercel (Terintegrasi dengan Spreadsheet)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={vercelUrlInput}
                      onChange={(e) => setVercelUrlInput(e.target.value)}
                      placeholder="https://nama-aplikasi-sekolah.vercel.app"
                      className="flex-1 h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono focus:outline-none focus:border-teal-500"
                    />
                    <button
                      type="button"
                      onClick={handleDetectActiveUrl}
                      className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Globe className="w-4 h-4 text-teal-700" />
                      <span>Deteksi URL Aktif</span>
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                Koneksi &amp; sinkronisasi ke Google Spreadsheet (termasuk akun pengguna, siswa, guru, mapel, kelas, nilai, jurnal, dan profil) berjalan <strong>otomatis</strong> saat aplikasi dijalankan, saat buat/ganti akun, dan setiap kali data disimpan atau dihapus tanpa perlu klik sinkronisasi manual.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={integrationBusy}
                  className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-medium flex items-center gap-2 whitespace-nowrap"
                >
                  <Link2 className="w-4 h-4" />
                  <span>{integrationBusy ? 'Menguji Koneksi...' : 'Patenkan URL & Tes Koneksi'}</span>
                </button>
                {database.sheetIntegration?.gasWebAppUrl && (
                  <button
                    type="button"
                    disabled={integrationBusy}
                    onClick={handleSyncToSheet}
                    className="px-4 py-2.5 rounded-xl border border-teal-200 bg-white hover:bg-teal-50 text-teal-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sinkronkan Manual Sekarang</span>
                  </button>
                )}
              </div>
            </form>

            {/* Environment Variables Vercel Box */}
            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Environment Variables Vercel (Otomatis Lintas Redeploy & Browser Baru)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Salin dan tempel di Vercel → Project Settings → Environment Variables agar <span className="font-mono">VITE_GAS_API_URL</span> & <span className="font-mono">VITE_VERCEL_APP_URL</span> otomatis aktif untuk semua pengunjung.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('vercel_env', vercelEnvSnippet)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'vercel_env' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'vercel_env' ? 'Env Disalin' : 'Salin Env Vercel'}</span>
                </button>
              </div>
              <pre className="text-xs font-mono bg-white border border-slate-200 rounded-xl p-3.5 overflow-x-auto text-slate-800">
                {vercelEnvSnippet}
              </pre>
            </div>
          </div>

          {/* Google Apps Script (Code.gs & Index.html) Export Panel */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Skrip Google Spreadsheet & Google Apps Script (Code.gs & Index.html)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unduh atau salin file Code.gs dan Index.html terbaru (sudah mencakup revisi login bersih, sinkron logo & favicon, serta hapus semua Mapel/Kelas).
                </p>
              </div>
              <button
                type="button"
                disabled={loadingGas}
                onClick={handleLoadGasFiles}
                className="px-4 py-2 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100/70 disabled:opacity-60 text-teal-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Code2 className="w-4 h-4" />
                <span>
                  {loadingGas
                    ? 'Memuat Skrip...'
                    : gasSource
                    ? 'Perbarui Code.gs & Index.html'
                    : 'Tampilkan File Code.gs & Index.html'}
                </span>
              </button>
            </div>

            {gasSource && (
              <div className="space-y-4 pt-2">
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Versi terbaru siap disalin atau diunduh ke proyek Google Apps Script Anda.
                  </span>
                  {gasSource.updatedAt && (
                    <span className="font-mono text-[11px]">
                      Dimuat: {new Date(gasSource.updatedAt).toLocaleTimeString('id-ID')}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/60">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-slate-800">Code.gs</span>
                        <span className="ml-2 text-[11px] font-mono text-slate-500">
                          ({gasSource.codeGs.split('\n').length} baris)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyText('codegs', gasSource.codeGs)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 flex items-center gap-1"
                        >
                          {copiedKey === 'codegs' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedKey === 'codegs' ? 'Disalin' : 'Salin'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadTextFile('Code.gs', gasSource.codeGs)}
                          className="px-2.5 py-1 rounded-lg bg-teal-700 text-white text-xs flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Unduh</span>
                        </button>
                      </div>
                    </div>
                    <pre className="text-[11px] font-mono bg-white border border-slate-200 rounded-lg p-3 max-h-52 overflow-auto text-slate-700">
                      {gasSource.codeGs}
                    </pre>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/60">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-slate-800">Index.html</span>
                        <span className="ml-2 text-[11px] font-mono text-slate-500">
                          ({gasSource.gasIndexHtml.split('\n').length} baris)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyText('indexhtml', gasSource.gasIndexHtml)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 flex items-center gap-1"
                        >
                          {copiedKey === 'indexhtml' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedKey === 'indexhtml' ? 'Disalin' : 'Salin'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadTextFile('Index.html', gasSource.gasIndexHtml)}
                          className="px-2.5 py-1 rounded-lg bg-teal-700 text-white text-xs flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Unduh</span>
                        </button>
                      </div>
                    </div>
                    <pre className="text-[11px] font-mono bg-white border border-slate-200 rounded-lg p-3 max-h-52 overflow-auto text-slate-700">
                      {gasSource.gasIndexHtml}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialog (Replaces window.confirm) */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-lg">
            <h3 className="font-display text-lg font-bold text-slate-900">{confirmModal.title}</h3>
            <p className="text-sm text-slate-600">{confirmModal.message}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  await confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
