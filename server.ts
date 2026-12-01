import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type {
  AppDatabase,
  AttendanceRecord,
  ClassRoom,
  GradeRecord,
  HomeroomAssignment,
  JournalEntry,
  KktpSetting,
  SchoolProfile,
  Student,
  Subject,
  Teacher,
  TeacherSubjectAssignment,
  UserRole,
} from './src/types.ts';

dotenv.config();

interface StoredUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface StoredSheetIntegration {
  gasWebAppUrl: string;
  vercelAppUrl: string;
  securityToken: string;
  isConnected: boolean;
  lastSyncAt: string | null;
  lastStatusMessage: string;
}

interface FullDatabase extends Omit<AppDatabase, 'sheetIntegration'> {
  users: StoredUser[];
  sheetIntegration: StoredSheetIntegration;
}

interface ActiveSession {
  token: string;
  username: string;
  fullName: string;
  role: UserRole;
  loginAt: string;
  expiresAt: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'siapgus_db.json');
const DB_BAK_FILE = path.resolve(DATA_DIR, 'siapgus_db.json.bak');
const DB_TMP_FILE = path.resolve(DATA_DIR, 'siapgus_db.json.tmp');
const DEFAULT_LOGO = '/src/assets/images/default_school_logo_1796054810002.jpg';

const sessions = new Map<string, ActiveSession>();
const dbExistedAtBoot = fs.existsSync(DB_FILE);
let backgroundSyncTimer: ReturnType<typeof setTimeout> | null = null;
let activeSheetSyncPromise: Promise<boolean> | null = null;
let startupConnectPromise: Promise<void> | null = null;

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const trimmedHash = typeof storedHash === 'string' ? storedHash.trim() : '';
  const trimmedSalt = typeof salt === 'string' ? salt.trim() : '';
  if (!trimmedHash) return false;

  // 1. SHA-256 hex (64 chars) — salted (`salt:password`) or unsalted (`password`) from Code.gs / Google Sheets
  if (trimmedHash.length === 64 && /^[0-9a-f]+$/i.test(trimmedHash)) {
    const input = trimmedSalt ? `${trimmedSalt}:${password}` : password;
    const shaHex = crypto.createHash('sha256').update(input).digest('hex');
    const derivedBuf = Buffer.from(shaHex, 'hex');
    const storedBuf = Buffer.from(trimmedHash.toLowerCase(), 'hex');
    if (derivedBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, storedBuf);
  }

  // 2. Node scrypt hex (128 chars)
  if (trimmedHash.length === 128 && /^[0-9a-f]+$/i.test(trimmedHash)) {
    if (!trimmedSalt) return false;
    const derived = crypto.scryptSync(password, trimmedSalt, 64);
    const storedBuf = Buffer.from(trimmedHash, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  }

  // 3. Plain-text fallback when admin entered password manually in Google Sheets Users tab
  const passBuf = Buffer.from(password, 'utf8');
  const storedBuf = Buffer.from(trimmedHash, 'utf8');
  if (passBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(passBuf, storedBuf);
}

function createInitialDatabase(): FullDatabase {
  const classes: ClassRoom[] = [];
  (['7', '8', '9'] as const).forEach((tingkat) => {
    (['A', 'B', 'C', 'D'] as const).forEach((rombel) => {
      classes.push({
        id: makeId('kls'),
        kodeKelas: `${tingkat}${rombel}`,
        tingkat,
        rombel,
      });
    });
  });

  const teachers: Teacher[] = [
    { id: 't_1', namaGuru: 'Budi Santoso, S.Pd.', jenisKelamin: 'Laki-laki', guruMapel: 'Bahasa Indonesia' },
    { id: 't_2', namaGuru: 'Dewi Lestari, M.Pd.', jenisKelamin: 'Perempuan', guruMapel: 'Ilmu Pengetahuan Alam' },
    { id: 't_3', namaGuru: 'Siti Rahayu, S.Pd.', jenisKelamin: 'Perempuan', guruMapel: 'Matematika' },
    { id: 't_4', namaGuru: 'Ahmad Wijaya, S.Pd.', jenisKelamin: 'Laki-laki', guruMapel: 'Bahasa Inggris' },
  ];

  const subjects: Subject[] = [
    { id: 's_1', kodeMapel: 'MTK', pelajaran: 'Matematika' },
    { id: 's_2', kodeMapel: 'BIN', pelajaran: 'Bahasa Indonesia' },
    { id: 's_3', kodeMapel: 'IPA', pelajaran: 'Ilmu Pengetahuan Alam' },
    { id: 's_4', kodeMapel: 'ING', pelajaran: 'Bahasa Inggris' },
  ];

  const students: Student[] = [
    { id: 'st_1', namaSiswa: 'Aditya Pratama', jenisKelamin: 'Laki-laki', tingkat: '7', rombel: 'A', kelas: '7A' },
    { id: 'st_2', namaSiswa: 'Aisyah Putri Rahma', jenisKelamin: 'Perempuan', tingkat: '7', rombel: 'A', kelas: '7A' },
    { id: 'st_3', namaSiswa: 'Bagas Kurniawan', jenisKelamin: 'Laki-laki', tingkat: '7', rombel: 'A', kelas: '7A' },
    { id: 'st_4', namaSiswa: 'Citra Maharani', jenisKelamin: 'Perempuan', tingkat: '7', rombel: 'A', kelas: '7A' },
    { id: 'st_5', namaSiswa: 'Dimas Saputra', jenisKelamin: 'Laki-laki', tingkat: '7', rombel: 'B', kelas: '7B' },
    { id: 'st_6', namaSiswa: 'Fajar Nugroho', jenisKelamin: 'Laki-laki', tingkat: '8', rombel: 'A', kelas: '8A' },
    { id: 'st_7', namaSiswa: 'Nabila Azzahra', jenisKelamin: 'Perempuan', tingkat: '8', rombel: 'A', kelas: '8A' },
    { id: 'st_8', namaSiswa: 'Rafi Ramadhan', jenisKelamin: 'Laki-laki', tingkat: '9', rombel: 'A', kelas: '9A' },
  ];

  const teacherSubjects: TeacherSubjectAssignment[] = [
    {
      id: 'ts_1',
      teacherId: 't_3',
      namaGuru: 'Siti Rahayu, S.Pd.',
      jenisKelamin: 'Perempuan',
      guruMapel: 'Matematika',
      subjectId: 's_1',
      kodeMapel: 'MTK',
      pelajaran: 'Matematika',
      kelas: '7A',
      kurikulum: 'Kurikulum Merdeka',
      tugasTambahan: 'Wali Kelas 7A',
    },
    {
      id: 'ts_2',
      teacherId: 't_3',
      namaGuru: 'Siti Rahayu, S.Pd.',
      jenisKelamin: 'Perempuan',
      guruMapel: 'Matematika',
      subjectId: 's_1',
      kodeMapel: 'MTK',
      pelajaran: 'Matematika',
      kelas: '7B',
      kurikulum: 'Kurikulum Merdeka',
      tugasTambahan: 'Wali Kelas 7A',
    },
    {
      id: 'ts_3',
      teacherId: 't_1',
      namaGuru: 'Budi Santoso, S.Pd.',
      jenisKelamin: 'Laki-laki',
      guruMapel: 'Bahasa Indonesia',
      subjectId: 's_2',
      kodeMapel: 'BIN',
      pelajaran: 'Bahasa Indonesia',
      kelas: '7A',
      kurikulum: 'Kurikulum Merdeka',
      tugasTambahan: 'Wali Kelas 8A',
    },
    {
      id: 'ts_4',
      teacherId: 't_2',
      namaGuru: 'Dewi Lestari, M.Pd.',
      jenisKelamin: 'Perempuan',
      guruMapel: 'Ilmu Pengetahuan Alam',
      subjectId: 's_3',
      kodeMapel: 'IPA',
      pelajaran: 'Ilmu Pengetahuan Alam',
      kelas: '7A',
      kurikulum: 'Kurikulum Merdeka',
      tugasTambahan: 'Kepala Lab IPA',
    },
  ];

  const homeroomTeachers: HomeroomAssignment[] = [
    {
      id: 'hr_1',
      teacherId: 't_3',
      namaGuru: 'Siti Rahayu, S.Pd.',
      jenisKelamin: 'Perempuan',
      guruMapel: 'Matematika',
      kelas: '7A',
      rombel: 'A',
      tugasTambahan: 'Wali Kelas 7A',
    },
    {
      id: 'hr_2',
      teacherId: 't_1',
      namaGuru: 'Budi Santoso, S.Pd.',
      jenisKelamin: 'Laki-laki',
      guruMapel: 'Bahasa Indonesia',
      kelas: '8A',
      rombel: 'A',
      tugasTambahan: 'Wali Kelas 8A',
    },
  ];

  return {
    users: [],
    schoolProfile: {
      namaSekolah: 'SMP Negeri 1 Nusantara',
      namaKepalaSekolah: 'Drs. H. Ahmad Fauzi, M.Pd.',
      nuptk: '196805121994031004',
      npsn: '20219876',
      akreditasi: 'A',
      kurikulum: 'Kurikulum Merdeka',
      kodePos: '60111',
      alamatSekolah: 'Jl. Pendidikan No. 45, Surabaya',
      telp: '(031) 555-0142',
      logoUrl: DEFAULT_LOGO,
    },
    sheetIntegration: {
      gasWebAppUrl: process.env.VITE_GAS_API_URL || '',
      vercelAppUrl: process.env.VITE_VERCEL_APP_URL || '',
      securityToken: '',
      isConnected: false,
      lastSyncAt: null,
      lastStatusMessage: 'Mode Lokal (Belum Terhubung Sheet)',
    },
    students,
    teachers,
    subjects,
    classes,
    teacherSubjects,
    homeroomTeachers,
    journals: [],
    kktpSettings: [],
    grades: [],
    attendance: [],
  };
}

function extractCleanVercelUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (!trimmed) return '';
  const envMatch = trimmed.match(/VITE_VERCEL_APP_URL=([^\s]+)/i);
  if (envMatch && envMatch[1]) {
    trimmed = envMatch[1].trim();
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && !isPrivateHost(parsed.hostname)) {
      return parsed.origin;
    }
  } catch {
    return '';
  }
  return '';
}

function mergeParsedDatabase(parsed: Partial<FullDatabase>): FullDatabase {
  const defaults = createInitialDatabase();
  const rawSheet = { ...defaults.sheetIntegration, ...(parsed.sheetIntegration || {}) };
  const cleanedVercel = extractCleanVercelUrl(rawSheet.vercelAppUrl) || defaults.sheetIntegration.vercelAppUrl;
  const cleanedGas = (rawSheet.gasWebAppUrl || defaults.sheetIntegration.gasWebAppUrl || '').trim();
  return {
    ...defaults,
    ...parsed,
    schoolProfile: { ...defaults.schoolProfile, ...(parsed.schoolProfile || {}) },
    sheetIntegration: {
      ...rawSheet,
      gasWebAppUrl: cleanedGas,
      vercelAppUrl: cleanedVercel,
    },
    users: Array.isArray(parsed.users) ? parsed.users : [],
    students: Array.isArray(parsed.students) ? parsed.students : [],
    teachers: Array.isArray(parsed.teachers) ? parsed.teachers : [],
    subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
    classes: Array.isArray(parsed.classes) ? parsed.classes : defaults.classes,
    teacherSubjects: Array.isArray(parsed.teacherSubjects) ? parsed.teacherSubjects : [],
    homeroomTeachers: Array.isArray(parsed.homeroomTeachers) ? parsed.homeroomTeachers : [],
    journals: Array.isArray(parsed.journals) ? parsed.journals : [],
    kktpSettings: Array.isArray(parsed.kktpSettings) ? parsed.kktpSettings : [],
    grades: Array.isArray(parsed.grades) ? parsed.grades : [],
    attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
  };
}

function tryReadDbFile(filePath: string): FullDatabase | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw) as Partial<FullDatabase>;
    if (!parsed || typeof parsed !== 'object') return null;
    return mergeParsedDatabase(parsed);
  } catch {
    return null;
  }
}

function writeDbAtomic(targetDb: FullDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const serialized = JSON.stringify(targetDb, null, 2);
  fs.writeFileSync(DB_TMP_FILE, serialized, 'utf8');
  if (fs.existsSync(DB_FILE)) {
    try {
      fs.copyFileSync(DB_FILE, DB_BAK_FILE);
    } catch {
      // Ignore backup copy errors, proceed with atomic rename
    }
  }
  fs.renameSync(DB_TMP_FILE, DB_FILE);
}

function loadDatabase(): FullDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const primary = tryReadDbFile(DB_FILE);
  if (primary) {
    return primary;
  }
  const backup = tryReadDbFile(DB_BAK_FILE);
  if (backup) {
    writeDbAtomic(backup);
    return backup;
  }
  const initial = createInitialDatabase();
  writeDbAtomic(initial);
  return initial;
}

function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
  );
}

function validateGasUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateHost(parsed.hostname)) return null;
    const allowedHosts = ['script.google.com', 'script.googleusercontent.com'];
    if (!allowedHosts.includes(parsed.hostname.toLowerCase())) return null;
    if (!parsed.pathname.endsWith('/exec') && !parsed.pathname.endsWith('/dev')) return null;
    return parsed;
  } catch {
    return null;
  }
}

function validateVercelUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  let candidate = rawUrl.trim();
  const envMatch = candidate.match(/VITE_VERCEL_APP_URL=([^\s]+)/i);
  if (envMatch && envMatch[1]) {
    candidate = envMatch[1].trim();
  }
  const parsed = new URL(candidate);
  if (parsed.protocol !== 'https:' || isPrivateHost(parsed.hostname)) {
    throw new Error('URL Aplikasi Vercel harus menggunakan protokol https:// yang valid.');
  }
  return parsed.origin;
}

function buildSheetSyncPayload(targetDb: FullDatabase) {
  return {
    ...sanitizeAppDatabase(targetDb),
    users: targetDb.users,
  };
}

function normalizeUserRole(rawRole: unknown): UserRole {
  const r = typeof rawRole === 'string' ? rawRole.trim().toLowerCase() : '';
  return r.includes('admin') ? 'admin' : 'guru';
}

function mergeRemoteUsersIntoLocal(remoteUsers: unknown): boolean {
  if (!Array.isArray(remoteUsers) || remoteUsers.length === 0) return false;
  let changed = false;
  const indexByKey = new Map<string, number>();
  db.users.forEach((u, idx) => {
    indexByKey.set(`${u.username.toLowerCase()}::${u.role}`, idx);
  });

  for (const raw of remoteUsers) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Partial<StoredUser> & { role?: unknown };
    const username = cleanStr(r.username, 60).toLowerCase();
    const role = normalizeUserRole(r.role);
    const fullName = cleanStr(r.fullName, 120);
    const salt = typeof r.salt === 'string' ? r.salt.trim() : '';
    const passwordHash = typeof r.passwordHash === 'string' ? r.passwordHash.trim() : '';
    if (!username || !passwordHash) continue;

    const key = `${username}::${role}`;
    const existingIdx = indexByKey.get(key);
    if (existingIdx === undefined) {
      indexByKey.set(key, db.users.length);
      db.users.push({
        id: cleanStr(r.id, 40) || makeId('usr'),
        username,
        fullName: fullName || username,
        role,
        salt,
        passwordHash,
        createdAt: cleanStr(r.createdAt, 50) || new Date().toISOString(),
      });
      changed = true;
    } else {
      const existing = db.users[existingIdx];
      const nextFullName = fullName || existing.fullName;
      if (
        existing.passwordHash !== passwordHash ||
        existing.salt !== salt ||
        existing.fullName !== nextFullName
      ) {
        db.users[existingIdx] = {
          ...existing,
          fullName: nextFullName,
          salt,
          passwordHash,
        };
        changed = true;
      }
    }
  }
  return changed;
}

async function verifyLoginViaGas(
  username: string,
  password: string,
  role: UserRole,
  timeoutMs = 20000
): Promise<{
  ok?: boolean;
  error?: string;
  spreadsheetName?: string;
  user?: { id?: string; username?: string; fullName?: string; role?: unknown };
  database?: Partial<FullDatabase>;
} | null> {
  const parsedGas = validateGasUrl(db.sheetIntegration?.gasWebAppUrl);
  if (!parsedGas) return null;
  try {
    const response = await fetch(parsedGas.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'verifyLogin',
        token: db.sheetIntegration.securityToken || '',
        username,
        password,
        role,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const json = (await response.json()) as {
      ok?: boolean;
      error?: string;
      spreadsheetName?: string;
      user?: { id?: string; username?: string; fullName?: string; role?: unknown };
      database?: Partial<FullDatabase>;
    };
    return json;
  } catch {
    return null;
  }
}

async function pullRemoteDataFromSheet(timeoutMs = 20000): Promise<{
  ok?: boolean;
  spreadsheetName?: string;
  database?: Partial<FullDatabase>;
} | null> {
  const parsedGas = validateGasUrl(db.sheetIntegration.gasWebAppUrl);
  if (!parsedGas) return null;
  try {
    const pullUrl = new URL(parsedGas.toString());
    pullUrl.searchParams.set('action', 'getAllData');
    if (db.sheetIntegration.securityToken) {
      pullUrl.searchParams.set('token', db.sheetIntegration.securityToken);
    }
    const resp = await fetch(pullUrl.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      ok?: boolean;
      spreadsheetName?: string;
      database?: Partial<FullDatabase>;
    };
    return json;
  } catch {
    return null;
  }
}

async function pushDatabaseToSheetNow(options?: { timeoutMs?: number }): Promise<boolean> {
  const parsedGas = validateGasUrl(db.sheetIntegration?.gasWebAppUrl);
  if (!parsedGas) return false;

  const runPush = async (): Promise<boolean> => {
    try {
      const response = await fetch(parsedGas.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'syncAll',
          token: db.sheetIntegration.securityToken || '',
          database: buildSheetSyncPayload(db),
        }),
        signal: AbortSignal.timeout(options?.timeoutMs ?? 20000),
      });
      if (!response.ok) return false;
      const json = (await response.json()) as { ok?: boolean; spreadsheetName?: string };
      if (!json?.ok) return false;

      const sheetTitle =
        json.spreadsheetName ||
        (db.sheetIntegration.lastStatusMessage.match(/^Terhubung ke Spreadsheet \((.+)\)$/)?.[1]) ||
        'SiApgus';
      db.sheetIntegration.isConnected = true;
      db.sheetIntegration.lastSyncAt = new Date().toISOString();
      db.sheetIntegration.lastStatusMessage = `Terhubung ke Spreadsheet (${sheetTitle})`;
      writeDbAtomic(db);
      return true;
    } catch {
      return false;
    }
  };

  if (activeSheetSyncPromise) {
    await activeSheetSyncPromise.catch(() => false);
  }
  activeSheetSyncPromise = runPush().finally(() => {
    activeSheetSyncPromise = null;
  });
  return activeSheetSyncPromise;
}

async function connectAndSyncWithSheet(options?: { hydrateAllIfFresh?: boolean }): Promise<void> {
  const configuredGas = db.sheetIntegration.gasWebAppUrl || process.env.VITE_GAS_API_URL || '';
  const parsedGas = validateGasUrl(configuredGas);
  if (!parsedGas) return;

  db.sheetIntegration.gasWebAppUrl = parsedGas.toString();
  if (!db.sheetIntegration.vercelAppUrl && process.env.VITE_VERCEL_APP_URL) {
    const cleanEnvVercel = extractCleanVercelUrl(process.env.VITE_VERCEL_APP_URL);
    if (cleanEnvVercel) {
      db.sheetIntegration.vercelAppUrl = cleanEnvVercel;
    }
  }

  try {
    const pingUrl = new URL(parsedGas.toString());
    pingUrl.searchParams.set('action', 'ping');
    if (db.sheetIntegration.securityToken) {
      pingUrl.searchParams.set('token', db.sheetIntegration.securityToken);
    }
    const pingResp = await fetch(pingUrl.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(20000),
    });
    if (!pingResp.ok) return;
    const pingJson = (await pingResp.json()) as { ok?: boolean; spreadsheetName?: string };
    if (!pingJson?.ok) return;

    const sheetTitle = pingJson.spreadsheetName || 'SiApgus';
    db.sheetIntegration.isConnected = true;
    db.sheetIntegration.lastStatusMessage = `Terhubung ke Spreadsheet (${sheetTitle})`;

    const remote = await pullRemoteDataFromSheet(20000);
    if (remote?.ok && remote.database) {
      if (options?.hydrateAllIfFresh) {
        const merged = mergeParsedDatabase({
          ...remote.database,
          users: db.users,
          sheetIntegration: {
            ...db.sheetIntegration,
            isConnected: true,
            lastSyncAt: new Date().toISOString(),
            lastStatusMessage: `Terhubung ke Spreadsheet (${remote.spreadsheetName || sheetTitle})`,
          },
        });
        db = merged;
        if (db.schoolProfile.logoUrl && db.schoolProfile.logoUrl !== DEFAULT_LOGO) {
          syncFaviconFiles(db.schoolProfile.logoUrl);
        }
      }
      mergeRemoteUsersIntoLocal(remote.database.users);
    }

    writeDbAtomic(db);
    await pushDatabaseToSheetNow({ timeoutMs: 20000 });
  } catch {
    // Keep existing local state if Google Apps Script cannot be reached temporarily
  }
}

function ensureStartupSheetSync(hydrateAllIfFresh = false): Promise<void> {
  if (!startupConnectPromise) {
    startupConnectPromise = connectAndSyncWithSheet({ hydrateAllIfFresh }).finally(() => {
      startupConnectPromise = null;
    });
  }
  return startupConnectPromise;
}

function scheduleBackgroundSheetSync(immediate = false): void {
  if (!db.sheetIntegration?.gasWebAppUrl) return;
  const parsedGas = validateGasUrl(db.sheetIntegration.gasWebAppUrl);
  if (!parsedGas) return;

  if (backgroundSyncTimer) {
    clearTimeout(backgroundSyncTimer);
  }
  backgroundSyncTimer = setTimeout(() => {
    void pushDatabaseToSheetNow({ timeoutMs: 20000 });
  }, immediate ? 50 : 800);
}

function saveDatabase(targetDb: FullDatabase, options?: { skipSheetSync?: boolean }): void {
  writeDbAtomic(targetDb);
  if (!options?.skipSheetSync) {
    scheduleBackgroundSheetSync(false);
  }
}

function resolveLogoBinary(logoUrl: string): { buffer: Buffer; contentType: string } | null {
  try {
    const dataMatch = logoUrl.match(
      /^data:(image\/(?:png|jpeg|jpg|webp|x-icon|vnd\.microsoft\.icon));base64,([A-Za-z0-9+/=]+)$/i
    );
    if (dataMatch) {
      const rawMime = dataMatch[1].toLowerCase();
      const contentType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      const buffer = Buffer.from(dataMatch[2], 'base64');
      if (buffer.length > 0) {
        return { buffer, contentType };
      }
      return null;
    }

    if (logoUrl.startsWith('/src/assets/')) {
      const assetsRoot = path.resolve(process.cwd(), 'src', 'assets');
      const relativeSub = logoUrl.replace(/^\/+/, '');
      const fullPath = path.resolve(process.cwd(), relativeSub);
      if (fullPath.startsWith(assetsRoot + path.sep) && fs.existsSync(fullPath)) {
        const ext = path.extname(fullPath).toLowerCase();
        const contentType =
          ext === '.png'
            ? 'image/png'
            : ext === '.webp'
            ? 'image/webp'
            : ext === '.ico'
            ? 'image/x-icon'
            : 'image/jpeg';
        return { buffer: fs.readFileSync(fullPath), contentType };
      }
    }
  } catch {
    return null;
  }
  return null;
}

function syncFaviconFiles(logoUrl: string): void {
  const resolved = resolveLogoBinary(logoUrl);
  if (!resolved) return;
  const publicDir = path.resolve(process.cwd(), 'public');
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }
  fs.writeFileSync(path.resolve(publicDir, 'favicon.ico'), resolved.buffer);
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    fs.writeFileSync(path.resolve(distDir, 'favicon.ico'), resolved.buffer);
  }
}

let db: FullDatabase = loadDatabase();
if (db.schoolProfile.logoUrl && db.schoolProfile.logoUrl !== DEFAULT_LOGO) {
  syncFaviconFiles(db.schoolProfile.logoUrl);
}

function sanitizeAppDatabase(data: FullDatabase): AppDatabase {
  return {
    schoolProfile: data.schoolProfile,
    sheetIntegration: {
      gasWebAppUrl: data.sheetIntegration.gasWebAppUrl,
      vercelAppUrl: data.sheetIntegration.vercelAppUrl,
      hasSecurityToken: Boolean(data.sheetIntegration.securityToken),
      isConnected: data.sheetIntegration.isConnected,
      lastSyncAt: data.sheetIntegration.lastSyncAt,
      lastStatusMessage: data.sheetIntegration.lastStatusMessage,
    },
    students: [...data.students].sort((a, b) => a.namaSiswa.localeCompare(b.namaSiswa, 'id')),
    teachers: [...data.teachers].sort((a, b) => a.namaGuru.localeCompare(b.namaGuru, 'id')),
    subjects: [...data.subjects].sort((a, b) => a.kodeMapel.localeCompare(b.kodeMapel, 'id')),
    classes: [...data.classes].sort((a, b) => a.kodeKelas.localeCompare(b.kodeKelas, 'id')),
    teacherSubjects: [...data.teacherSubjects].sort((a, b) => a.namaGuru.localeCompare(b.namaGuru, 'id')),
    homeroomTeachers: [...data.homeroomTeachers].sort((a, b) => a.namaGuru.localeCompare(b.namaGuru, 'id')),
    journals: data.journals,
    kktpSettings: data.kktpSettings,
    grades: data.grades,
    attendance: data.attendance,
  };
}

interface AuthedRequest extends Request {
  session?: ActiveSession;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login tidak ditemukan. Silakan login kembali.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) sessions.delete(token);
    res.status(401).json({ error: 'Sesi login telah berakhir. Silakan login kembali.' });
    return;
  }
  req.session = session;
  next();
}

function requireRole(role: UserRole) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.session || req.session.role !== role) {
      res.status(403).json({ error: 'Anda tidak memiliki izin untuk aksi ini.' });
      return;
    }
    next();
  };
}

function cleanStr(val: unknown, maxLen = 300): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Serve dynamic favicon.ico synced with saved school logo
  app.get('/favicon.ico', (_req, res) => {
    const resolved = resolveLogoBinary(db.schoolProfile.logoUrl);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (resolved) {
      res.setHeader('Content-Type', resolved.contentType);
      res.send(resolved.buffer);
      return;
    }
    const publicFavicon = path.resolve(process.cwd(), 'public', 'favicon.ico');
    if (fs.existsSync(publicFavicon)) {
      res.sendFile(publicFavicon);
      return;
    }
    res.status(204).end();
  });

  // Public school branding for Login screen
  app.get('/api/public/school', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (db.users.length === 0 && db.sheetIntegration.gasWebAppUrl) {
      await Promise.race([
        ensureStartupSheetSync(false),
        new Promise<void>((resolve) => setTimeout(resolve, 2500)),
      ]);
    }
    res.json({
      schoolProfile: db.schoolProfile,
      registeredCount: db.users.length,
    });
  });

  // Register new user (Daftar Baru)
  app.post('/api/auth/register', async (req, res) => {
    const username = cleanStr(req.body?.username, 60).toLowerCase();
    const fullName = cleanStr(req.body?.fullName, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'guru' ? 'guru' : null;

    if (!role) {
      res.status(400).json({ error: 'Role harus dipilih antara Admin atau Guru.' });
      return;
    }
    if (!username || username.length < 3 || !/^[a-z0-9_.-]+$/.test(username)) {
      res.status(400).json({ error: 'Username minimal 3 karakter (huruf, angka, titik, atau garis bawah).' });
      return;
    }
    if (!fullName || fullName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
      return;
    }
    if (!password || password.length < 4) {
      res.status(400).json({ error: 'Password minimal 4 karakter.' });
      return;
    }

    const exists = db.users.some((u) => u.username === username && u.role === role);
    if (exists) {
      res.status(409).json({ error: `Username "${username}" untuk role ${role} sudah terdaftar.` });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const newUser: StoredUser = {
      id: makeId('usr'),
      username,
      fullName,
      role,
      salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);

    // If registering as Guru and not yet in Guru list, add automatically so Admin/Guru stay synced
    if (role === 'guru') {
      const teacherExists = db.teachers.some(
        (t) => t.namaGuru.toLowerCase() === fullName.toLowerCase()
      );
      if (!teacherExists) {
        db.teachers.push({
          id: makeId('t'),
          namaGuru: fullName,
          jenisKelamin: 'Laki-laki',
          guruMapel: cleanStr(req.body?.guruMapel, 100) || 'Umum',
        });
      }
    }

    saveDatabase(db, { skipSheetSync: true });
    const synced = await pushDatabaseToSheetNow({ timeoutMs: 15000 });
    if (!synced) {
      scheduleBackgroundSheetSync(true);
    }

    res.status(201).json({
      syncedToSheet: synced,
      message: synced
        ? 'Pendaftaran berhasil & akun otomatis tersimpan ke Google Spreadsheet. Silakan login.'
        : 'Pendaftaran berhasil. Silakan login menggunakan username dan password Anda.',
    });
  });

  function findMatchingLocalUser(
    targetUsername: string,
    targetPassword: string,
    preferredRole: UserRole
  ): StoredUser | undefined {
    const exactRoleMatch = db.users.find(
      (u) =>
        u.username.toLowerCase() === targetUsername &&
        u.role === preferredRole &&
        verifyPassword(targetPassword, u.salt, u.passwordHash)
    );
    if (exactRoleMatch) return exactRoleMatch;

    return db.users.find(
      (u) =>
        u.username.toLowerCase() === targetUsername &&
        verifyPassword(targetPassword, u.salt, u.passwordHash)
    );
  }

  // Login (Masuk / Ganti Akun) — automatically verifies accounts stored in Google Spreadsheets
  app.post('/api/auth/login', async (req, res) => {
    const username = cleanStr(req.body?.username, 60).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'guru' ? 'guru' : null;

    if (!role || !username || !password) {
      res.status(400).json({ error: 'Role, username, dan password wajib diisi.' });
      return;
    }

    let user = findMatchingLocalUser(username, password, role);
    let remoteHasUsersField = false;

    if (!user && db.sheetIntegration.gasWebAppUrl) {
      const remote = await pullRemoteDataFromSheet(20000);
      if (remote?.ok && remote.database) {
        remoteHasUsersField = Array.isArray(remote.database.users);
        const merged = mergeRemoteUsersIntoLocal(remote.database.users);
        const sheetTitle = remote.spreadsheetName || 'SiApgus';
        db.sheetIntegration.isConnected = true;
        db.sheetIntegration.lastStatusMessage = `Terhubung ke Spreadsheet (${sheetTitle})`;
        if (merged) {
          writeDbAtomic(db);
          user = findMatchingLocalUser(username, password, role);
        }
      }

      // Direct verification via Apps Script endpoint (supports older/custom Sheets password formats)
      if (!user) {
        const gasAuth = await verifyLoginViaGas(username, password, role, 20000);
        if (gasAuth?.ok && gasAuth.user) {
          remoteHasUsersField = true;
          const verifiedRole = normalizeUserRole(gasAuth.user.role || role);
          const verifiedUsername = cleanStr(gasAuth.user.username, 60).toLowerCase() || username;
          const verifiedFullName = cleanStr(gasAuth.user.fullName, 120) || verifiedUsername;

          if (gasAuth.database && Array.isArray(gasAuth.database.users)) {
            mergeRemoteUsersIntoLocal(gasAuth.database.users);
          }

          const { salt, hash } = hashPassword(password);
          const existingIdx = db.users.findIndex(
            (u) => u.username.toLowerCase() === verifiedUsername && u.role === verifiedRole
          );
          if (existingIdx >= 0) {
            db.users[existingIdx] = {
              ...db.users[existingIdx],
              fullName: verifiedFullName,
              salt,
              passwordHash: hash,
            };
            user = db.users[existingIdx];
          } else {
            const syncedUser: StoredUser = {
              id: cleanStr(gasAuth.user.id, 40) || makeId('usr'),
              username: verifiedUsername,
              fullName: verifiedFullName,
              role: verifiedRole,
              salt,
              passwordHash: hash,
              createdAt: new Date().toISOString(),
            };
            db.users.push(syncedUser);
            user = syncedUser;
          }

          if (gasAuth.spreadsheetName) {
            db.sheetIntegration.isConnected = true;
            db.sheetIntegration.lastStatusMessage = `Terhubung ke Spreadsheet (${gasAuth.spreadsheetName})`;
          }
          writeDbAtomic(db);
        }
      }
    }

    if (!user) {
      if (db.sheetIntegration.gasWebAppUrl && !remoteHasUsersField && db.users.length === 0) {
        res.status(401).json({
          error:
            'Akun di Spreadsheet belum terbaca karena skrip Google Apps Script (Code.gs) belum diperbarui/deploy ulang. Silakan daftar atau perbarui Code.gs dari menu Setting Profil.',
        });
        return;
      }
      res.status(401).json({ error: 'Username, password, atau role tidak sesuai.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    const loginAt = new Date().toISOString();
    const session: ActiveSession = {
      token,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      loginAt,
      expiresAt: Date.now() + 12 * 60 * 60 * 1000,
    };
    sessions.set(token, session);

    if (db.sheetIntegration.gasWebAppUrl) {
      if (!db.sheetIntegration.isConnected) {
        await ensureStartupSheetSync(false);
      } else {
        scheduleBackgroundSheetSync(true);
      }
    }

    res.json({
      session: {
        token: session.token,
        username: session.username,
        fullName: session.fullName,
        role: session.role,
        loginAt: session.loginAt,
      },
      database: sanitizeAppDatabase(db),
    });
  });

  // Logout (Ganti Akun)
  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.session) {
      sessions.delete(req.session.token);
    }
    scheduleBackgroundSheetSync(true);
    res.json({ ok: true });
  });

  // Fetch full synced state
  app.get('/api/data', requireAuth, async (_req, res) => {
    if (!db.sheetIntegration.isConnected && db.sheetIntegration.gasWebAppUrl) {
      await ensureStartupSheetSync(false);
    }
    res.json(sanitizeAppDatabase(db));
  });

  // --- ADMIN ROUTES ---
  // Students CRUD & bulk operations
  app.post('/api/admin/students', requireAuth, requireRole('admin'), (req, res) => {
    const namaSiswa = cleanStr(req.body?.namaSiswa, 120);
    const jenisKelamin = req.body?.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki';
    const tingkat = ['7', '8', '9'].includes(req.body?.tingkat) ? req.body.tingkat : '7';
    const rombel = ['A', 'B', 'C', 'D'].includes(req.body?.rombel) ? req.body.rombel : 'A';
    if (!namaSiswa) {
      res.status(400).json({ error: 'Nama siswa wajib diisi.' });
      return;
    }
    const student: Student = {
      id: makeId('st'),
      namaSiswa,
      jenisKelamin,
      tingkat,
      rombel,
      kelas: `${tingkat}${rombel}`,
    };
    db.students.push(student);
    saveDatabase(db);
    res.status(201).json(sanitizeAppDatabase(db));
  });

  app.put('/api/admin/students/:id', requireAuth, requireRole('admin'), (req, res) => {
    const idx = db.students.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
      return;
    }
    const namaSiswa = cleanStr(req.body?.namaSiswa, 120);
    const jenisKelamin = req.body?.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki';
    const tingkat = ['7', '8', '9'].includes(req.body?.tingkat) ? req.body.tingkat : db.students[idx].tingkat;
    const rombel = ['A', 'B', 'C', 'D'].includes(req.body?.rombel) ? req.body.rombel : db.students[idx].rombel;
    if (!namaSiswa) {
      res.status(400).json({ error: 'Nama siswa wajib diisi.' });
      return;
    }
    db.students[idx] = {
      ...db.students[idx],
      namaSiswa,
      jenisKelamin,
      tingkat,
      rombel,
      kelas: `${tingkat}${rombel}`,
    };
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  app.post('/api/admin/students/import', requireAuth, requireRole('admin'), (req, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const imported: Student[] = [];
    for (const row of rows) {
      const namaSiswa = cleanStr(row?.namaSiswa, 120);
      if (!namaSiswa) continue;
      const jkRaw = cleanStr(row?.jenisKelamin, 20).toLowerCase();
      const jenisKelamin: 'Laki-laki' | 'Perempuan' =
        jkRaw.startsWith('p') || jkRaw === 'perempuan' ? 'Perempuan' : 'Laki-laki';
      const kelasRaw = cleanStr(row?.kelas, 10).toUpperCase().replace(/\s+/g, '');
      const match = kelasRaw.match(/^([789])([ABCD])$/);
      const tingkat = (match ? match[1] : '7') as '7' | '8' | '9';
      const rombel = (match ? match[2] : 'A') as 'A' | 'B' | 'C' | 'D';
      imported.push({
        id: makeId('st'),
        namaSiswa,
        jenisKelamin,
        tingkat,
        rombel,
        kelas: `${tingkat}${rombel}`,
      });
    }
    db.students.push(...imported);
    saveDatabase(db);
    res.json({ importedCount: imported.length, database: sanitizeAppDatabase(db) });
  });

  app.delete('/api/admin/students/all', requireAuth, requireRole('admin'), (_req, res) => {
    db.students = [];
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  app.delete('/api/admin/students/:id', requireAuth, requireRole('admin'), (req, res) => {
    db.students = db.students.filter((s) => s.id !== req.params.id);
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  // Teachers CRUD & bulk operations
  app.post('/api/admin/teachers', requireAuth, requireRole('admin'), (req, res) => {
    const namaGuru = cleanStr(req.body?.namaGuru, 120);
    const jenisKelamin = req.body?.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki';
    const guruMapel = cleanStr(req.body?.guruMapel, 120);
    if (!namaGuru || !guruMapel) {
      res.status(400).json({ error: 'Nama guru dan mata pelajaran wajib diisi.' });
      return;
    }
    const teacher: Teacher = { id: makeId('t'), namaGuru, jenisKelamin, guruMapel };
    db.teachers.push(teacher);
    saveDatabase(db);
    res.status(201).json(sanitizeAppDatabase(db));
  });

  app.put('/api/admin/teachers/:id', requireAuth, requireRole('admin'), (req, res) => {
    const idx = db.teachers.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data guru tidak ditemukan.' });
      return;
    }
    const namaGuru = cleanStr(req.body?.namaGuru, 120);
    const jenisKelamin = req.body?.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki';
    const guruMapel = cleanStr(req.body?.guruMapel, 120);
    if (!namaGuru || !guruMapel) {
      res.status(400).json({ error: 'Nama guru dan mata pelajaran wajib diisi.' });
      return;
    }
    db.teachers[idx] = { ...db.teachers[idx], namaGuru, jenisKelamin, guruMapel };
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  app.post('/api/admin/teachers/import', requireAuth, requireRole('admin'), (req, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const imported: Teacher[] = [];
    for (const row of rows) {
      const namaGuru = cleanStr(row?.namaGuru, 120);
      if (!namaGuru) continue;
      const jkRaw = cleanStr(row?.jenisKelamin, 20).toLowerCase();
      const jenisKelamin: 'Laki-laki' | 'Perempuan' =
        jkRaw.startsWith('p') || jkRaw === 'perempuan' ? 'Perempuan' : 'Laki-laki';
      const guruMapel = cleanStr(row?.guruMapel, 120) || 'Umum';
      imported.push({ id: makeId('t'), namaGuru, jenisKelamin, guruMapel });
    }
    db.teachers.push(...imported);
    saveDatabase(db);
    res.json({ importedCount: imported.length, database: sanitizeAppDatabase(db) });
  });

  app.delete('/api/admin/teachers/all', requireAuth, requireRole('admin'), (_req, res) => {
    db.teachers = [];
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  app.delete('/api/admin/teachers/:id', requireAuth, requireRole('admin'), (req, res) => {
    db.teachers = db.teachers.filter((t) => t.id !== req.params.id);
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  // Subjects (Mata Pelajaran)
  app.post('/api/admin/subjects', requireAuth, requireRole('admin'), (req, res) => {
    const kodeMapel = cleanStr(req.body?.kodeMapel, 20).toUpperCase();
    const pelajaran = cleanStr(req.body?.pelajaran, 120);
    if (!kodeMapel || !pelajaran) {
      res.status(400).json({ error: 'Kode mapel dan nama pelajaran wajib diisi.' });
      return;
    }
    db.subjects.push({ id: makeId('s'), kodeMapel, pelajaran });
    saveDatabase(db);
    res.status(201).json(sanitizeAppDatabase(db));
  });

  app.delete('/api/admin/subjects/all', requireAuth, requireRole('admin'), (_req, res) => {
    db.subjects = [];
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  app.delete('/api/admin/subjects/:id', requireAuth, requireRole('admin'), (req, res) => {
    db.subjects = db.subjects.filter((s) => s.id !== req.params.id);
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  // Classes (Kelas & Rombel)
  app.post('/api/admin/classes', requireAuth, requireRole('admin'), (req, res) => {
    const tingkat = ['7', '8', '9'].includes(req.body?.tingkat) ? req.body.tingkat : '7';
    const rombel = ['A', 'B', 'C', 'D'].includes(req.body?.rombel) ? req.body.rombel : 'A';
    const kodeKelas = cleanStr(req.body?.kodeKelas, 10).toUpperCase() || `${tingkat}${rombel}`;
    const exists = db.classes.some((c) => c.kodeKelas === kodeKelas);
    if (exists) {
      res.status(409).json({ error: `Kelas ${kodeKelas} sudah ada.` });
      return;
    }
    db.classes.push({ id: makeId('kls'), kodeKelas, tingkat, rombel });
    saveDatabase(db);
    res.status(201).json(sanitizeAppDatabase(db));
  });

  app.delete('/api/admin/classes/all', requireAuth, requireRole('admin'), (_req, res) => {
    db.classes = [];
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  app.delete('/api/admin/classes/:id', requireAuth, requireRole('admin'), (req, res) => {
    db.classes = db.classes.filter((c) => c.id !== req.params.id);
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  // Teacher Subject Assignments (Guru Mata Pelajaran)
  app.post('/api/admin/teacher-subjects', requireAuth, requireRole('admin'), (req, res) => {
    const teacher = db.teachers.find((t) => t.id === req.body?.teacherId);
    const subject = db.subjects.find((s) => s.id === req.body?.subjectId);
    const kelas = cleanStr(req.body?.kelas, 15);
    const kurikulum = cleanStr(req.body?.kurikulum, 60) || db.schoolProfile.kurikulum;
    const tugasTambahan = cleanStr(req.body?.tugasTambahan, 120) || '-';

    if (!teacher || !subject || !kelas) {
      res.status(400).json({ error: 'Guru, Mata Pelajaran, dan Kelas wajib dipilih.' });
      return;
    }

    const item: TeacherSubjectAssignment = {
      id: makeId('ts'),
      teacherId: teacher.id,
      namaGuru: teacher.namaGuru,
      jenisKelamin: teacher.jenisKelamin,
      guruMapel: teacher.guruMapel,
      subjectId: subject.id,
      kodeMapel: subject.kodeMapel,
      pelajaran: subject.pelajaran,
      kelas,
      kurikulum,
      tugasTambahan,
    };
    db.teacherSubjects.push(item);
    saveDatabase(db);
    res.status(201).json(sanitizeAppDatabase(db));
  });

  app.put('/api/admin/teacher-subjects/:id', requireAuth, requireRole('admin'), (req, res) => {
    const idx = db.teacherSubjects.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data guru mata pelajaran tidak ditemukan.' });
      return;
    }
    const teacher = db.teachers.find((t) => t.id === req.body?.teacherId) || {
      id: db.teacherSubjects[idx].teacherId,
      namaGuru: db.teacherSubjects[idx].namaGuru,
      jenisKelamin: db.teacherSubjects[idx].jenisKelamin,
      guruMapel: db.teacherSubjects[idx].guruMapel,
    };
    const subject = db.subjects.find((s) => s.id === req.body?.subjectId) || {
      id: db.teacherSubjects[idx].subjectId,
      kodeMapel: db.teacherSubjects[idx].kodeMapel,
      pelajaran: db.teacherSubjects[idx].pelajaran,
    };
    const kelas = cleanStr(req.body?.kelas, 15) || db.teacherSubjects[idx].kelas;
    const kurikulum = cleanStr(req.body?.kurikulum, 60) || db.teacherSubjects[idx].kurikulum;
    const tugasTambahan = cleanStr(req.body?.tugasTambahan, 120) || '-';

    db.teacherSubjects[idx] = {
      ...db.teacherSubjects[idx],
      teacherId: teacher.id,
      namaGuru: teacher.namaGuru,
      jenisKelamin: teacher.jenisKelamin,
      guruMapel: teacher.guruMapel,
      subjectId: subject.id,
      kodeMapel: subject.kodeMapel,
      pelajaran: subject.pelajaran,
      kelas,
      kurikulum,
      tugasTambahan,
    };
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  app.delete('/api/admin/teacher-subjects/all', requireAuth, requireRole('admin'), (_req, res) => {
    db.teacherSubjects = [];
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  app.delete('/api/admin/teacher-subjects/:id', requireAuth, requireRole('admin'), (req, res) => {
    db.teacherSubjects = db.teacherSubjects.filter((item) => item.id !== req.params.id);
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  // Homeroom Assignments (Wali Kelas)
  app.post('/api/admin/homerooms', requireAuth, requireRole('admin'), (req, res) => {
    const teacher = db.teachers.find((t) => t.id === req.body?.teacherId);
    const kelas = cleanStr(req.body?.kelas, 15);
    const rombel = cleanStr(req.body?.rombel, 5) || kelas.slice(-1);
    const tugasTambahan = cleanStr(req.body?.tugasTambahan, 120) || `Wali Kelas ${kelas}`;

    if (!teacher || !kelas) {
      res.status(400).json({ error: 'Guru dan Kelas wajib dipilih.' });
      return;
    }

    const existingClassIdx = db.homeroomTeachers.findIndex((h) => h.kelas === kelas);
    const entry: HomeroomAssignment = {
      id: existingClassIdx >= 0 ? db.homeroomTeachers[existingClassIdx].id : makeId('hr'),
      teacherId: teacher.id,
      namaGuru: teacher.namaGuru,
      jenisKelamin: teacher.jenisKelamin,
      guruMapel: teacher.guruMapel,
      kelas,
      rombel,
      tugasTambahan,
    };

    if (existingClassIdx >= 0) {
      db.homeroomTeachers[existingClassIdx] = entry;
    } else {
      db.homeroomTeachers.push(entry);
    }
    saveDatabase(db);
    res.status(201).json(sanitizeAppDatabase(db));
  });

  app.put('/api/admin/homerooms/:id', requireAuth, requireRole('admin'), (req, res) => {
    const idx = db.homeroomTeachers.findIndex((h) => h.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data wali kelas tidak ditemukan.' });
      return;
    }
    const teacher = db.teachers.find((t) => t.id === req.body?.teacherId);
    const kelas = cleanStr(req.body?.kelas, 15) || db.homeroomTeachers[idx].kelas;
    const rombel = cleanStr(req.body?.rombel, 5) || kelas.slice(-1);
    const tugasTambahan = cleanStr(req.body?.tugasTambahan, 120) || `Wali Kelas ${kelas}`;

    db.homeroomTeachers[idx] = {
      ...db.homeroomTeachers[idx],
      teacherId: teacher ? teacher.id : db.homeroomTeachers[idx].teacherId,
      namaGuru: teacher ? teacher.namaGuru : db.homeroomTeachers[idx].namaGuru,
      jenisKelamin: teacher ? teacher.jenisKelamin : db.homeroomTeachers[idx].jenisKelamin,
      guruMapel: teacher ? teacher.guruMapel : db.homeroomTeachers[idx].guruMapel,
      kelas,
      rombel,
      tugasTambahan,
    };
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  app.delete('/api/admin/homerooms/:id', requireAuth, requireRole('admin'), (req, res) => {
    db.homeroomTeachers = db.homeroomTeachers.filter((h) => h.id !== req.params.id);
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  // School Profile Settings
  app.put('/api/admin/school-profile', requireAuth, requireRole('admin'), (req, res) => {
    const body = req.body || {};
    const isValidDataImage =
      typeof body.logoUrl === 'string' &&
      /^data:image\/(png|jpeg|jpg|webp|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/i.test(body.logoUrl);
    const isValidAssetLogo =
      typeof body.logoUrl === 'string' &&
      body.logoUrl.startsWith('/src/assets/');
    const logoUrl = isValidDataImage || isValidAssetLogo ? body.logoUrl : db.schoolProfile.logoUrl;

    const updated: SchoolProfile = {
      namaSekolah: cleanStr(body.namaSekolah, 140) || db.schoolProfile.namaSekolah,
      namaKepalaSekolah: cleanStr(body.namaKepalaSekolah, 140) || db.schoolProfile.namaKepalaSekolah,
      nuptk: cleanStr(body.nuptk, 40),
      npsn: cleanStr(body.npsn, 40),
      akreditasi: ['A', 'B', 'C'].includes(body.akreditasi) ? body.akreditasi : db.schoolProfile.akreditasi,
      kurikulum: cleanStr(body.kurikulum, 60) || db.schoolProfile.kurikulum,
      kodePos: cleanStr(body.kodePos, 15),
      alamatSekolah: cleanStr(body.alamatSekolah, 250),
      telp: cleanStr(body.telp, 40),
      logoUrl,
    };
    db.schoolProfile = updated;
    saveDatabase(db);
    syncFaviconFiles(updated.logoUrl);
    res.json(sanitizeAppDatabase(db));
  });

  // Patenkan URL & Tes Koneksi Vercel <-> Google Spreadsheet
  app.post('/api/admin/sheet-integration', requireAuth, requireRole('admin'), async (req, res) => {
    const rawGasUrl = cleanStr(req.body?.gasWebAppUrl, 500);
    const rawVercelUrl = cleanStr(req.body?.vercelAppUrl, 300);
    const rawToken = typeof req.body?.securityToken === 'string'
      ? req.body.securityToken.trim().slice(0, 200)
      : '';
    const clearToken = Boolean(req.body?.clearToken);

    if (!rawGasUrl) {
      res.status(400).json({ error: 'URL Web App Google Apps Script (.../exec) wajib diisi.' });
      return;
    }

    const parsedGas = validateGasUrl(rawGasUrl);
    if (!parsedGas) {
      res.status(400).json({
        error: 'URL Web App harus menggunakan https://script.google.com/.../exec yang valid.',
      });
      return;
    }

    let normalizedVercel = '';
    try {
      normalizedVercel = validateVercelUrl(rawVercelUrl);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'URL Vercel tidak valid.',
      });
      return;
    }

    const effectiveToken = clearToken
      ? ''
      : rawToken || db.sheetIntegration.securityToken || '';

    db.sheetIntegration = {
      ...db.sheetIntegration,
      gasWebAppUrl: parsedGas.toString(),
      vercelAppUrl: normalizedVercel,
      securityToken: effectiveToken,
    };

    try {
      const pingUrl = new URL(parsedGas.toString());
      pingUrl.searchParams.set('action', 'ping');
      if (effectiveToken) {
        pingUrl.searchParams.set('token', effectiveToken);
      }

      const response = await fetch(pingUrl.toString(), {
        method: 'GET',
        signal: AbortSignal.timeout(20000),
      });
      const text = await response.text();
      let json: { ok?: boolean; spreadsheetName?: string; error?: string } | null = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }

      if (response.ok && json?.ok) {
        const sheetTitle = json.spreadsheetName || 'SiApgus';
        db.sheetIntegration.isConnected = true;
        db.sheetIntegration.lastSyncAt = new Date().toISOString();
        db.sheetIntegration.lastStatusMessage = `Terhubung ke Spreadsheet (${sheetTitle})`;
        saveDatabase(db, { skipSheetSync: true });
        await pushDatabaseToSheetNow({ timeoutMs: 20000 });
        res.json({
          ok: true,
          message: `Koneksi berhasil! URL telah dipatenkan, terhubung ke "${sheetTitle}", dan seluruh data & akun tersinkron otomatis.`,
          database: sanitizeAppDatabase(db),
        });
        return;
      }

      db.sheetIntegration.isConnected = false;
      db.sheetIntegration.lastStatusMessage =
        json?.error || 'URL tersimpan, namun endpoint Code.gs belum merespons JSON (pastikan akses Web App diset "Siapa saja").';
      saveDatabase(db, { skipSheetSync: true });
      res.status(200).json({
        ok: false,
        message: db.sheetIntegration.lastStatusMessage,
        database: sanitizeAppDatabase(db),
      });
    } catch {
      db.sheetIntegration.isConnected = false;
      db.sheetIntegration.lastStatusMessage =
        'URL tersimpan, namun koneksi ke Google Apps Script gagal dijangkau saat tes ping.';
      saveDatabase(db, { skipSheetSync: true });
      res.status(200).json({
        ok: false,
        message: db.sheetIntegration.lastStatusMessage,
        database: sanitizeAppDatabase(db),
      });
    }
  });

  app.post('/api/admin/sheet-integration/sync', requireAuth, requireRole('admin'), async (_req, res) => {
    const parsedGas = validateGasUrl(db.sheetIntegration.gasWebAppUrl);
    if (!parsedGas) {
      res.status(400).json({ error: 'URL Web App Google Apps Script belum dikonfigurasi.' });
      return;
    }

    const synced = await pushDatabaseToSheetNow({ timeoutMs: 20000 });
    if (!synced) {
      res.status(502).json({ error: 'Gagal menghubungi Web App Code.gs saat sinkronisasi.' });
      return;
    }
    res.json({
      ok: true,
      message: 'Seluruh data & daftar akun berhasil disinkronkan ke Google Spreadsheet.',
      database: sanitizeAppDatabase(db),
    });
  });

  // --- GURU ROUTES ---
  // Teaching Journal (Jurnal Pembelajaran)
  app.post('/api/guru/journals', requireAuth, requireRole('guru'), (req: AuthedRequest, res) => {
    const body = req.body || {};
    const entry: JournalEntry = {
      id: makeId('jrn'),
      teacherUsername: req.session!.username,
      namaGuru: req.session!.fullName,
      hariTanggal: cleanStr(body.hariTanggal, 40),
      kelas: cleanStr(body.kelas, 20),
      jamKe: cleanStr(body.jamKe, 20),
      capaianPembelajaran: cleanStr(body.capaianPembelajaran, 400),
      tujuanPembelajaran: cleanStr(body.tujuanPembelajaran, 400),
      kbm: cleanStr(body.kbm, 400),
      refleksiDanAsesmen: cleanStr(body.refleksiDanAsesmen, 400),
      siswaTidakHadir: cleanStr(body.siswaTidakHadir, 200) || 'Nihil',
    };
    if (!entry.hariTanggal || !entry.kelas) {
      res.status(400).json({ error: 'Hari/Tanggal dan Kelas wajib diisi.' });
      return;
    }
    db.journals.unshift(entry);
    saveDatabase(db);
    res.status(201).json(sanitizeAppDatabase(db));
  });

  app.put('/api/guru/journals/:id', requireAuth, requireRole('guru'), (req, res) => {
    const idx = db.journals.findIndex((j) => j.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Jurnal tidak ditemukan.' });
      return;
    }
    const body = req.body || {};
    db.journals[idx] = {
      ...db.journals[idx],
      hariTanggal: cleanStr(body.hariTanggal, 40) || db.journals[idx].hariTanggal,
      kelas: cleanStr(body.kelas, 20) || db.journals[idx].kelas,
      jamKe: cleanStr(body.jamKe, 20),
      capaianPembelajaran: cleanStr(body.capaianPembelajaran, 400),
      tujuanPembelajaran: cleanStr(body.tujuanPembelajaran, 400),
      kbm: cleanStr(body.kbm, 400),
      refleksiDanAsesmen: cleanStr(body.refleksiDanAsesmen, 400),
      siswaTidakHadir: cleanStr(body.siswaTidakHadir, 200) || 'Nihil',
    };
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  app.delete('/api/guru/journals/:id', requireAuth, requireRole('guru'), (req, res) => {
    db.journals = db.journals.filter((j) => j.id !== req.params.id);
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  // KKTP Settings
  app.post('/api/guru/kktp', requireAuth, requireRole('guru'), (req, res) => {
    const body = req.body || {};
    const assignmentKey = cleanStr(body.assignmentKey, 120);
    if (!assignmentKey) {
      res.status(400).json({ error: 'Kunci penugasan tidak valid.' });
      return;
    }
    const kktpNum = Math.min(100, Math.max(0, Number(body.kktp) || 75));
    const idx = db.kktpSettings.findIndex((k) => k.assignmentKey === assignmentKey);
    const setting: KktpSetting = {
      id: idx >= 0 ? db.kktpSettings[idx].id : makeId('kktp'),
      assignmentKey,
      tahunPelajaran: cleanStr(body.tahunPelajaran, 20),
      semester: body.semester === 'Genap' ? 'Genap' : 'Ganjil',
      kelas: cleanStr(body.kelas, 15),
      kodeMapel: cleanStr(body.kodeMapel, 20),
      kktp: kktpNum,
      capaianPembelajaran: cleanStr(body.capaianPembelajaran, 500),
      deskripsiBaik: cleanStr(body.deskripsiBaik, 300),
      deskripsiPerluBimbingan: cleanStr(body.deskripsiPerluBimbingan, 300),
    };
    if (idx >= 0) {
      db.kktpSettings[idx] = setting;
    } else {
      db.kktpSettings.push(setting);
    }
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  // Save Grades (batch or per-student)
  app.post('/api/guru/grades', requireAuth, requireRole('guru'), (req: AuthedRequest, res) => {
    const records = Array.isArray(req.body?.records) ? req.body.records : [];
    for (const incoming of records) {
      const assignmentKey = cleanStr(incoming?.assignmentKey, 120);
      const studentId = cleanStr(incoming?.studentId, 40);
      if (!assignmentKey || !studentId) continue;

      const idx = db.grades.findIndex(
        (g) => g.assignmentKey === assignmentKey && g.studentId === studentId
      );
      const existing = idx >= 0 ? db.grades[idx] : null;
      const clampScore = (val: unknown): number | null => {
        if (val === null || val === undefined || val === '') return null;
        const num = Number(val);
        if (Number.isNaN(num)) return null;
        return Math.min(100, Math.max(0, Math.round(num * 100) / 100));
      };

      const record: GradeRecord = {
        id: existing ? existing.id : makeId('grd'),
        assignmentKey,
        tahunPelajaran: cleanStr(incoming.tahunPelajaran, 20) || existing?.tahunPelajaran || '',
        semester: incoming.semester === 'Genap' ? 'Genap' : 'Ganjil',
        kelas: cleanStr(incoming.kelas, 15) || existing?.kelas || '',
        kodeMapel: cleanStr(incoming.kodeMapel, 20) || existing?.kodeMapel || '',
        pelajaran: cleanStr(incoming.pelajaran, 120) || existing?.pelajaran || '',
        namaGuru: cleanStr(incoming.namaGuru, 120) || req.session!.fullName,
        studentId,
        namaSiswa: cleanStr(incoming.namaSiswa, 120) || existing?.namaSiswa || '',
        sumatif1: incoming.sumatif1 !== undefined ? clampScore(incoming.sumatif1) : (existing?.sumatif1 ?? null),
        sumatif2: incoming.sumatif2 !== undefined ? clampScore(incoming.sumatif2) : (existing?.sumatif2 ?? null),
        sumatif3: incoming.sumatif3 !== undefined ? clampScore(incoming.sumatif3) : (existing?.sumatif3 ?? null),
        sts: incoming.sts !== undefined ? clampScore(incoming.sts) : (existing?.sts ?? null),
        sas: incoming.sas !== undefined ? clampScore(incoming.sas) : (existing?.sas ?? null),
        sumatif1Saved: incoming.sumatif1Saved !== undefined ? Boolean(incoming.sumatif1Saved) : (existing?.sumatif1Saved ?? false),
        sumatif2Saved: incoming.sumatif2Saved !== undefined ? Boolean(incoming.sumatif2Saved) : (existing?.sumatif2Saved ?? false),
        sumatif3Saved: incoming.sumatif3Saved !== undefined ? Boolean(incoming.sumatif3Saved) : (existing?.sumatif3Saved ?? false),
        stsSaved: incoming.stsSaved !== undefined ? Boolean(incoming.stsSaved) : (existing?.stsSaved ?? false),
        sasSaved: incoming.sasSaved !== undefined ? Boolean(incoming.sasSaved) : (existing?.sasSaved ?? false),
        nilaiSisipan: incoming.nilaiSisipan !== undefined ? clampScore(incoming.nilaiSisipan) : (existing?.nilaiSisipan ?? null),
        capaianSisipan: incoming.capaianSisipan !== undefined ? cleanStr(incoming.capaianSisipan, 500) : (existing?.capaianSisipan ?? ''),
        nilaiAkhir: incoming.nilaiAkhir !== undefined ? clampScore(incoming.nilaiAkhir) : (existing?.nilaiAkhir ?? null),
        capaianAkhir: incoming.capaianAkhir !== undefined ? cleanStr(incoming.capaianAkhir, 500) : (existing?.capaianAkhir ?? ''),
      };

      if (idx >= 0) {
        db.grades[idx] = record;
      } else {
        db.grades.push(record);
      }
    }
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  // Save Attendance (Wali Kelas only)
  app.post('/api/guru/attendance', requireAuth, requireRole('guru'), (req: AuthedRequest, res) => {
    const tanggal = cleanStr(req.body?.tanggal, 20);
    const kelas = cleanStr(req.body?.kelas, 15);
    const studentId = cleanStr(req.body?.studentId, 40);
    const namaSiswa = cleanStr(req.body?.namaSiswa, 120);
    const statusRaw = req.body?.status;
    const status: AttendanceRecord['status'] = ['Hadir', 'Sakit', 'Ijin', 'Alpha'].includes(statusRaw)
      ? statusRaw
      : 'Hadir';

    if (!tanggal || !kelas || !studentId) {
      res.status(400).json({ error: 'Tanggal, kelas, dan siswa wajib diisi.' });
      return;
    }

    // Verify logged-in teacher is assigned as Wali Kelas for this class
    const isWali = db.homeroomTeachers.some(
      (h) => h.kelas === kelas && h.namaGuru.toLowerCase() === req.session!.fullName.toLowerCase()
    );
    if (!isWali) {
      res.status(403).json({ error: 'Hanya Wali Kelas yang ditunjuk untuk kelas ini yang dapat mengisi absensi.' });
      return;
    }

    const idx = db.attendance.findIndex(
      (a) => a.tanggal === tanggal && a.kelas === kelas && a.studentId === studentId
    );
    const rec: AttendanceRecord = {
      id: idx >= 0 ? db.attendance[idx].id : makeId('abs'),
      tanggal,
      kelas,
      studentId,
      namaSiswa,
      status,
      waliKelas: req.session!.fullName,
    };
    if (idx >= 0) {
      db.attendance[idx] = rec;
    } else {
      db.attendance.push(rec);
    }
    saveDatabase(db);
    res.json(sanitizeAppDatabase(db));
  });

  // Serve Google Apps Script files (Code.gs and gas/Index.html) for download/copy in Admin Settings
  app.get('/api/gas-files', requireAuth, requireRole('admin'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const baseDir = process.cwd();
    const codeGsPath = path.resolve(baseDir, 'Code.gs');
    const indexHtmlPath = path.resolve(baseDir, 'gas', 'Index.html');
    const codeGs = codeGsPath.startsWith(baseDir + path.sep) && fs.existsSync(codeGsPath)
      ? fs.readFileSync(codeGsPath, 'utf8')
      : '';
    const gasIndexHtml = indexHtmlPath.startsWith(baseDir + path.sep) && fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf8')
      : '';
    res.json({ codeGs, gasIndexHtml, updatedAt: new Date().toISOString() });
  });

  const httpServer = http.createServer(app);

  // Vite middleware in dev, dist static files in prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`SiApgus server running on http://0.0.0.0:${port}`);
  });

  // Auto-connect and sync with Google Spreadsheet immediately whenever app starts
  void ensureStartupSheetSync(!dbExistedAtBoot);
}

startServer();
