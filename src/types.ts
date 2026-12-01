export type UserRole = 'admin' | 'guru';

export interface UserSession {
  token: string;
  username: string;
  fullName: string;
  role: UserRole;
  loginAt: string;
}

export interface SchoolProfile {
  namaSekolah: string;
  namaKepalaSekolah: string;
  nuptk: string;
  npsn: string;
  akreditasi: 'A' | 'B' | 'C';
  kurikulum: string;
  kodePos: string;
  alamatSekolah: string;
  telp: string;
  logoUrl: string;
}

export interface Student {
  id: string;
  namaSiswa: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  tingkat: '7' | '8' | '9';
  rombel: 'A' | 'B' | 'C' | 'D';
  kelas: string;
}

export interface Teacher {
  id: string;
  namaGuru: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  guruMapel: string;
}

export interface Subject {
  id: string;
  kodeMapel: string;
  pelajaran: string;
}

export interface ClassRoom {
  id: string;
  kodeKelas: string;
  tingkat: '7' | '8' | '9';
  rombel: 'A' | 'B' | 'C' | 'D';
}

export interface TeacherSubjectAssignment {
  id: string;
  teacherId: string;
  namaGuru: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  guruMapel: string;
  subjectId: string;
  kodeMapel: string;
  pelajaran: string;
  kelas: string;
  kurikulum: string;
  tugasTambahan: string;
}

export interface HomeroomAssignment {
  id: string;
  teacherId: string;
  namaGuru: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  guruMapel: string;
  kelas: string;
  rombel: string;
  tugasTambahan: string;
}

export interface JournalEntry {
  id: string;
  teacherUsername: string;
  namaGuru: string;
  hariTanggal: string;
  kelas: string;
  jamKe: string;
  capaianPembelajaran: string;
  tujuanPembelajaran: string;
  kbm: string;
  refleksiDanAsesmen: string;
  siswaTidakHadir: string;
}

export interface KktpSetting {
  id: string;
  assignmentKey: string;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
  kelas: string;
  kodeMapel: string;
  kktp: number;
  capaianPembelajaran: string;
  deskripsiBaik: string;
  deskripsiPerluBimbingan: string;
}

export interface GradeRecord {
  id: string;
  assignmentKey: string;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
  kelas: string;
  kodeMapel: string;
  pelajaran: string;
  namaGuru: string;
  studentId: string;
  namaSiswa: string;
  sumatif1: number | null;
  sumatif2: number | null;
  sumatif3: number | null;
  sts: number | null;
  sas: number | null;
  sumatif1Saved: boolean;
  sumatif2Saved: boolean;
  sumatif3Saved: boolean;
  stsSaved: boolean;
  sasSaved: boolean;
  nilaiSisipan: number | null;
  capaianSisipan: string;
  nilaiAkhir: number | null;
  capaianAkhir: string;
}

export type AttendanceStatus = 'Hadir' | 'Sakit' | 'Ijin' | 'Alpha';

export interface AttendanceRecord {
  id: string;
  tanggal: string;
  kelas: string;
  studentId: string;
  namaSiswa: string;
  status: AttendanceStatus;
  waliKelas: string;
}

export interface SheetIntegrationConfig {
  gasWebAppUrl: string;
  vercelAppUrl: string;
  hasSecurityToken: boolean;
  isConnected: boolean;
  lastSyncAt: string | null;
  lastStatusMessage: string;
}

export interface AppDatabase {
  schoolProfile: SchoolProfile;
  sheetIntegration: SheetIntegrationConfig;
  students: Student[];
  teachers: Teacher[];
  subjects: Subject[];
  classes: ClassRoom[];
  teacherSubjects: TeacherSubjectAssignment[];
  homeroomTeachers: HomeroomAssignment[];
  journals: JournalEntry[];
  kktpSettings: KktpSetting[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
}
