import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AttendanceRecord,
  GradeRecord,
  SchoolProfile,
  Student,
  Teacher,
} from '../types';

export function exportStudentsToXlsx(students: Student[]): void {
  const rows = students.map((s, idx) => ({
    No: idx + 1,
    'Nama Siswa': s.namaSiswa,
    'Jenis Kelamin': s.jenisKelamin,
    Kelas: s.kelas,
    Tingkat: s.tingkat,
    Rombel: s.rombel,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data Siswa');
  XLSX.writeFile(wb, 'SiApgus_Data_Siswa.xlsx');
}

export async function parseStudentsXlsx(
  file: File
): Promise<Array<{ namaSiswa: string; jenisKelamin: string; kelas: string }>> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName]);
  return rawRows
    .map((row) => {
      const nama =
        String(row['Nama Siswa'] || row['namaSiswa'] || row['Nama'] || row['nama'] || '').trim();
      const jk =
        String(row['Jenis Kelamin'] || row['jenisKelamin'] || row['JK'] || 'Laki-laki').trim();
      const kelas =
        String(row['Kelas'] || row['kelas'] || `${row['Tingkat'] || '7'}${row['Rombel'] || 'A'}`).trim();
      return { namaSiswa: nama, jenisKelamin: jk, kelas };
    })
    .filter((r) => r.namaSiswa.length > 0);
}

export function exportTeachersToXlsx(teachers: Teacher[]): void {
  const rows = teachers.map((t, idx) => ({
    No: idx + 1,
    'Nama Guru': t.namaGuru,
    'Jenis Kelamin': t.jenisKelamin,
    'Guru Mata Pelajaran': t.guruMapel,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data Guru');
  XLSX.writeFile(wb, 'SiApgus_Data_Guru.xlsx');
}

export async function parseTeachersXlsx(
  file: File
): Promise<Array<{ namaGuru: string; jenisKelamin: string; guruMapel: string }>> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName]);
  return rawRows
    .map((row) => {
      const nama =
        String(row['Nama Guru'] || row['namaGuru'] || row['Nama'] || row['nama'] || '').trim();
      const jk =
        String(row['Jenis Kelamin'] || row['jenisKelamin'] || row['JK'] || 'Laki-laki').trim();
      const mapel =
        String(row['Guru Mata Pelajaran'] || row['guruMapel'] || row['Mapel'] || 'Umum').trim();
      return { namaGuru: nama, jenisKelamin: jk, guruMapel: mapel };
    })
    .filter((r) => r.namaGuru.length > 0);
}

export function exportRaporStudentToXlsx(params: {
  school: SchoolProfile;
  student: Student;
  tahunPelajaran: string;
  semester: string;
  waliKelas: string;
  grades: GradeRecord[];
  attendanceSummary: { hadir: number; sakit: number; ijin: number; alpha: number };
}): void {
  const { school, student, tahunPelajaran, semester, waliKelas, grades, attendanceSummary } = params;
  const headerRows = [
    ['LAPORAN HASIL BELAJAR (RAPOR ONLINE)'],
    ['Nama Sekolah', school.namaSekolah, 'NPSN', school.npsn],
    ['Alamat', school.alamatSekolah, 'Kurikulum', school.kurikulum],
    ['Nama Siswa', student.namaSiswa, 'Kelas', student.kelas],
    ['Tahun Pelajaran', tahunPelajaran, 'Semester', semester],
    ['Wali Kelas', waliKelas, 'Kepala Sekolah', school.namaKepalaSekolah],
    [],
    ['No', 'Kode Mapel', 'Mata Pelajaran', 'Guru Pengajar', 'Nilai Akhir', 'Capaian Kompetensi'],
    ...grades.map((g, idx) => [
      idx + 1,
      g.kodeMapel,
      g.pelajaran,
      g.namaGuru,
      g.nilaiAkhir ?? '-',
      g.capaianAkhir || '-',
    ]),
    [],
    ['Rekap Kehadiran'],
    ['Hadir', attendanceSummary.hadir, 'Sakit', attendanceSummary.sakit],
    ['Ijin', attendanceSummary.ijin, 'Alpha', attendanceSummary.alpha],
  ];
  const ws = XLSX.utils.aoa_to_sheet(headerRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Rapor_${student.namaSiswa.slice(0, 20)}`);
  XLSX.writeFile(wb, `Rapor_${student.namaSiswa.replace(/\s+/g, '_')}_${student.kelas}.xlsx`);
}

export function exportAttendancePdf(params: {
  school: SchoolProfile;
  kelas: string;
  periodeLabel: string;
  waliKelas: string;
  rows: Array<{
    namaSiswa: string;
    hadir: number;
    sakit: number;
    ijin: number;
    alpha: number;
    records: AttendanceRecord[];
  }>;
}): void {
  const { school, kelas, periodeLabel, waliKelas, rows } = params;
  const doc = new jsPDF();

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(school.namaSekolah.toUpperCase(), 105, 16, { align: 'center' });
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${school.alamatSekolah} · Telp: ${school.telp} · NPSN: ${school.npsn}`, 105, 22, { align: 'center' });
  doc.line(14, 26, 196, 26);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('REKAPITULASI ABSENSI SISWA', 105, 34, { align: 'center' });

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Kelas: ${kelas}`, 14, 42);
  doc.text(`Periode: ${periodeLabel}`, 14, 48);
  doc.text(`Wali Kelas: ${waliKelas}`, 120, 42);

  autoTable(doc, {
    startY: 54,
    head: [['No', 'Nama Siswa', 'Hadir (H)', 'Sakit (S)', 'Ijin (I)', 'Alpha (A)', 'Total Pertemuan']],
    body: rows.map((r, i) => [
      i + 1,
      r.namaSiswa,
      r.hadir,
      r.sakit,
      r.ijin,
      r.alpha,
      r.hadir + r.sakit + r.ijin + r.alpha,
    ]),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [15, 118, 110], textColor: 255 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120;
  const signY = Math.min(finalY + 18, 250);

  doc.setFontSize(9.5);
  doc.text('Mengetahui,', 14, signY);
  doc.text('Kepala Sekolah', 14, signY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(school.namaKepalaSekolah, 14, signY + 25);
  doc.setFont('helvetica', 'normal');
  doc.text(`NUPTK. ${school.nuptk || '-'}`, 14, signY + 30);

  doc.text(`Wali Kelas ${kelas},`, 135, signY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(waliKelas, 135, signY + 25);

  doc.save(`Absensi_Kelas_${kelas}.pdf`);
}

export function exportRaporPdf(params: {
  school: SchoolProfile;
  student: Student;
  tahunPelajaran: string;
  semester: string;
  waliKelas: string;
  grades: GradeRecord[];
  attendanceSummary: { hadir: number; sakit: number; ijin: number; alpha: number };
}): void {
  const { school, student, tahunPelajaran, semester, waliKelas, grades, attendanceSummary } = params;
  const doc = new jsPDF();

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(school.namaSekolah.toUpperCase(), 105, 15, { align: 'center' });
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${school.alamatSekolah} · Kode Pos ${school.kodePos} · Telp ${school.telp}`, 105, 21, { align: 'center' });
  doc.text(`NPSN: ${school.npsn} · Akreditasi: ${school.akreditasi} · ${school.kurikulum}`, 105, 26, { align: 'center' });
  doc.line(14, 30, 196, 30);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('LAPORAN HASIL BELAJAR SISWA (RAPOR)', 105, 38, { align: 'center' });

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Nama Siswa : ${student.namaSiswa}`, 14, 47);
  doc.text(`Jenis Kelamin : ${student.jenisKelamin}`, 14, 53);
  doc.text(`Kelas / Rombel : ${student.kelas}`, 125, 47);
  doc.text(`Tahun / Semester : ${tahunPelajaran} (${semester})`, 125, 53);

  autoTable(doc, {
    startY: 60,
    head: [['No', 'Mata Pelajaran', 'Nilai Akhir', 'Capaian Kompetensi']],
    body:
      grades.length > 0
        ? grades.map((g, i) => [
            i + 1,
            `${g.pelajaran}\n(${g.namaGuru})`,
            g.nilaiAkhir ?? '-',
            g.capaianAkhir || 'Belum dihitung',
          ])
        : [['-', 'Belum ada data nilai mata pelajaran untuk siswa ini', '-', '-']],
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      1: { cellWidth: 50 },
      2: { cellWidth: 24, halign: 'center' },
      3: { cellWidth: 96 },
    },
    headStyles: { fillColor: [15, 118, 110], textColor: 255 },
  });

  const afterGradesY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120;

  autoTable(doc, {
    startY: afterGradesY + 8,
    head: [['Ketidakhadiran', 'Jumlah Hari']],
    body: [
      ['Hadir', `${attendanceSummary.hadir} hari`],
      ['Sakit', `${attendanceSummary.sakit} hari`],
      ['Ijin', `${attendanceSummary.ijin} hari`],
      ['Tanpa Keterangan (Alpha)', `${attendanceSummary.alpha} hari`],
    ],
    styles: { fontSize: 9, cellPadding: 2.5 },
    tableWidth: 90,
    headStyles: { fillColor: [51, 65, 85], textColor: 255 },
  });

  const afterAttY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 170;
  const signY = Math.min(afterAttY + 14, 248);

  doc.setFontSize(9.5);
  doc.text('Mengetahui,', 14, signY);
  doc.text('Kepala Sekolah', 14, signY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(school.namaKepalaSekolah, 14, signY + 24);
  doc.setFont('helvetica', 'normal');
  doc.text(`NUPTK. ${school.nuptk || '-'}`, 14, signY + 29);

  doc.text(`Wali Kelas ${student.kelas},`, 135, signY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(waliKelas, 135, signY + 24);

  doc.save(`Rapor_${student.namaSiswa.replace(/\s+/g, '_')}_${student.kelas}.pdf`);
}
