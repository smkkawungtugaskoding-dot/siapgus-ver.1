/**
 * SiApgus - Sistem Aplikasi Guru Sekolah
 * Google Apps Script Backend & Pembuat Database Google Spreadsheet Otomatis
 * Versi Update: Sinkronisasi Profil & Logo, Hapus Semua Mapel/Kelas, dan Backup Lengkap 12 Sheet
 *
 * Cara Penggunaan:
 * 1. Buka https://script.google.com atau Google Sheets -> Ekstensi -> Apps Script.
 * 2. Tempel kode ini ke file Code.gs, lalu buat file HTML bernama Index.html dari konten gas/Index.html.
 * 3. Jalankan fungsi setupDatabase() satu kali untuk membuat seluruh sheet database otomatis.
 * 4. Klik Terapkan -> Deployment Baru -> Aplikasi Web -> Eksekusi sebagai: Saya, Yang memiliki akses: Siapa saja.
 */

const SHEET_SCHEMA = {
  Users: ['ID', 'Username', 'FullName', 'Role', 'Salt', 'PasswordHash', 'CreatedAt'],
  Siswa: ['ID', 'NamaSiswa', 'JenisKelamin', 'Tingkat', 'Rombel', 'Kelas'],
  Guru: ['ID', 'NamaGuru', 'JenisKelamin', 'GuruMapel'],
  Mapel: ['ID', 'KodeMapel', 'Pelajaran'],
  Kelas: ['ID', 'KodeKelas', 'Tingkat', 'Rombel'],
  GuruMapel: ['ID', 'TeacherID', 'NamaGuru', 'JenisKelamin', 'GuruMapel', 'SubjectID', 'KodeMapel', 'Pelajaran', 'Kelas', 'Kurikulum', 'TugasTambahan'],
  WaliKelas: ['ID', 'TeacherID', 'NamaGuru', 'JenisKelamin', 'GuruMapel', 'Kelas', 'Rombel', 'TugasTambahan'],
  SettingProfil: ['NamaSekolah', 'NamaKepalaSekolah', 'NUPTK', 'NPSN', 'Akreditasi', 'Kurikulum', 'KodePos', 'AlamatSekolah', 'Telp', 'LogoUrl'],
  Jurnal: ['ID', 'TeacherUsername', 'NamaGuru', 'HariTanggal', 'Kelas', 'JamKe', 'CapaianPembelajaran', 'TujuanPembelajaran', 'KBM', 'RefleksiDanAsesmen', 'SiswaTidakHadir'],
  KKTP: ['ID', 'AssignmentKey', 'TahunPelajaran', 'Semester', 'Kelas', 'KodeMapel', 'KKTP', 'CapaianPembelajaran', 'DeskripsiBaik', 'DeskripsiPerluBimbingan'],
  Nilai: ['ID', 'AssignmentKey', 'TahunPelajaran', 'Semester', 'Kelas', 'KodeMapel', 'Pelajaran', 'NamaGuru', 'StudentID', 'NamaSiswa', 'Sumatif1', 'Sumatif2', 'Sumatif3', 'STS', 'SAS', 'Sumatif1Saved', 'Sumatif2Saved', 'Sumatif3Saved', 'STSSaved', 'SASSaved', 'NilaiSisipan', 'CapaianSisipan', 'NilaiAkhir', 'CapaianAkhir'],
  Absensi: ['ID', 'Tanggal', 'Kelas', 'StudentID', 'NamaSiswa', 'Status', 'WaliKelas']
};

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const ssId = props.getProperty('SIAPGUS_SPREADSHEET_ID');
  let ss = null;

  if (ssId) {
    try {
      ss = SpreadsheetApp.openById(ssId);
    } catch (e) {
      ss = null;
    }
  }
  if (!ss) {
    try {
      ss = SpreadsheetApp.getActiveSpreadsheet();
    } catch (e) {
      ss = null;
    }
  }
  if (!ss) {
    ss = SpreadsheetApp.create('Database_SiApgus_Sekolah');
  }
  props.setProperty('SIAPGUS_SPREADSHEET_ID', ss.getId());
  return ss;
}

function setupDatabase() {
  const ss = getSpreadsheet_();
  Object.keys(SHEET_SCHEMA).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    const headers = SHEET_SCHEMA[sheetName];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0F766E').setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
    }
  });

  // Seed default Kelas 7A-9D hanya saat database baru pertama kali dibuat
  const props = PropertiesService.getScriptProperties();
  const kelasSheet = ss.getSheetByName('Kelas');
  if (!props.getProperty('SIAPGUS_SEEDED_CLASSES') && kelasSheet.getLastRow() <= 1) {
    const rows = [];
    ['7', '8', '9'].forEach(function (t) {
      ['A', 'B', 'C', 'D'].forEach(function (r) {
        rows.push(['kls_' + Utilities.getUuid().slice(0, 8), t + r, t, r]);
      });
    });
    kelasSheet.getRange(2, 1, rows.length, 4).setValues(rows);
    props.setProperty('SIAPGUS_SEEDED_CLASSES', '1');
  }

  // Seed default SettingProfil jika masih kosong
  const profilSheet = ss.getSheetByName('SettingProfil');
  if (profilSheet.getLastRow() <= 1) {
    profilSheet.appendRow([
      'SMP Negeri 1 Nusantara',
      'Drs. H. Ahmad Fauzi, M.Pd.',
      '196805121994031004',
      '20219876',
      'A',
      'Kurikulum Merdeka',
      '60111',
      'Jl. Pendidikan No. 45, Surabaya',
      '(031) 555-0142',
      ''
    ]);
  }

  return ss.getUrl();
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifyApiToken_(providedToken) {
  const expected = PropertiesService.getScriptProperties().getProperty('SIAPGUS_API_TOKEN');
  if (!expected) return true;
  return String(providedToken || '') === String(expected);
}

function doGet(e) {
  setupDatabase();
  const params = (e && e.parameter) ? e.parameter : {};
  if (params.action === 'ping') {
    if (!verifyApiToken_(params.token)) {
      return jsonOut_({ ok: false, error: 'Token keamanan tidak valid.' });
    }
    const ss = getSpreadsheet_();
    return jsonOut_({
      ok: true,
      app: 'SiApgus',
      spreadsheetName: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      timestamp: new Date().toISOString()
    });
  }
  if (params.action === 'getAllData') {
    if (!verifyApiToken_(params.token)) {
      return jsonOut_({ ok: false, error: 'Token keamanan tidak valid.' });
    }
    const ss = getSpreadsheet_();
    return jsonOut_({
      ok: true,
      spreadsheetName: ss.getName(),
      database: getAllData()
    });
  }

  const sp = getPublicSchool();
  const tpl = HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('SiApgus — ' + (sp.namaSekolah || 'Sistem Aplikasi Guru Sekolah'))
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');

  if (sp.logoUrl && /^https?:\/\//i.test(String(sp.logoUrl))) {
    try {
      tpl.setFaviconUrl(String(sp.logoUrl));
    } catch (err) {
      // Abaikan jika URL bukan ikon publik
    }
  }
  return tpl;
}

function doPost(e) {
  setupDatabase();
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    if (!verifyApiToken_(body.token)) {
      return jsonOut_({ ok: false, error: 'Token keamanan tidak valid.' });
    }
    const action = body.action || 'ping';
    if (action === 'ping') {
      const ss = getSpreadsheet_();
      return jsonOut_({
        ok: true,
        app: 'SiApgus',
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        timestamp: new Date().toISOString()
      });
    }
    if (action === 'setToken' && body.newToken !== undefined) {
      PropertiesService.getScriptProperties().setProperty('SIAPGUS_API_TOKEN', String(body.newToken || ''));
      return jsonOut_({ ok: true });
    }
    if (action === 'syncAll' && body.database) {
      const ss = getSpreadsheet_();
      syncAllFromClient_(body.database);
      return jsonOut_({
        ok: true,
        spreadsheetName: ss.getName(),
        syncedAt: new Date().toISOString()
      });
    }
    if (action === 'getAllData') {
      const ss = getSpreadsheet_();
      return jsonOut_({
        ok: true,
        spreadsheetName: ss.getName(),
        database: getAllData()
      });
    }
    if (action === 'verifyLogin') {
      const result = loginUser(body);
      const ss = getSpreadsheet_();
      return jsonOut_({
        ok: true,
        spreadsheetName: ss.getName(),
        session: result.session,
        user: result.user,
        database: result.database
      });
    }
    return jsonOut_({ ok: false, error: 'Aksi tidak dikenali.' });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function syncAllFromClient_(data) {
  const ss = getSpreadsheet_();
  if (data.schoolProfile) {
    saveSchoolProfile(data.schoolProfile);
  }
  const replaceSheet = function (sheetName, rows) {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;
    if (sheet.getLastRow() > 1) {
      sheet.deleteRows(2, sheet.getLastRow() - 1);
    }
    if (rows && rows.length > 0) {
      sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
    }
  };

  if (Array.isArray(data.users)) {
    const existingUsers = sheetToObjects_('Users', [
      'id', 'username', 'fullName', 'role', 'salt', 'passwordHash', 'createdAt'
    ]);
    const userMap = {};
    existingUsers.forEach(function (u) {
      const key = String(u.username || '').toLowerCase() + '::' + String(u.role || 'guru');
      if (u.username) userMap[key] = u;
    });
    data.users.forEach(function (u) {
      const key = String(u.username || '').toLowerCase() + '::' + String(u.role || 'guru');
      if (u.username) userMap[key] = u;
    });
    const mergedUsers = Object.keys(userMap).map(function (k) {
      const u = userMap[k];
      return [
        u.id || ('usr_' + Utilities.getUuid().slice(0, 8)),
        String(u.username || '').toLowerCase(),
        String(u.fullName || ''),
        u.role === 'admin' ? 'admin' : 'guru',
        String(u.salt || ''),
        String(u.passwordHash || ''),
        String(u.createdAt || new Date().toISOString())
      ];
    });
    replaceSheet('Users', mergedUsers);
  }

  if (Array.isArray(data.students)) {
    replaceSheet('Siswa', data.students.map(function (s) {
      return [s.id, s.namaSiswa, s.jenisKelamin, String(s.tingkat), String(s.rombel), s.kelas];
    }));
  }
  if (Array.isArray(data.teachers)) {
    replaceSheet('Guru', data.teachers.map(function (t) {
      return [t.id, t.namaGuru, t.jenisKelamin, t.guruMapel];
    }));
  }
  if (Array.isArray(data.subjects)) {
    replaceSheet('Mapel', data.subjects.map(function (m) {
      return [m.id, m.kodeMapel, m.pelajaran];
    }));
  }
  if (Array.isArray(data.classes)) {
    replaceSheet('Kelas', data.classes.map(function (c) {
      return [c.id, c.kodeKelas, String(c.tingkat), String(c.rombel)];
    }));
  }
  if (Array.isArray(data.teacherSubjects)) {
    replaceSheet('GuruMapel', data.teacherSubjects.map(function (g) {
      return [
        g.id, g.teacherId, g.namaGuru, g.jenisKelamin, g.guruMapel,
        g.subjectId, g.kodeMapel, g.pelajaran, g.kelas, g.kurikulum, g.tugasTambahan
      ];
    }));
  }
  if (Array.isArray(data.homeroomTeachers)) {
    replaceSheet('WaliKelas', data.homeroomTeachers.map(function (w) {
      return [
        w.id, w.teacherId, w.namaGuru, w.jenisKelamin, w.guruMapel,
        w.kelas, w.rombel, w.tugasTambahan
      ];
    }));
  }
  if (Array.isArray(data.journals)) {
    replaceSheet('Jurnal', data.journals.map(function (j) {
      return [
        j.id, j.teacherUsername, j.namaGuru, j.hariTanggal, j.kelas, j.jamKe,
        j.capaianPembelajaran, j.tujuanPembelajaran, j.kbm, j.refleksiDanAsesmen, j.siswaTidakHadir
      ];
    }));
  }
  if (Array.isArray(data.kktpSettings)) {
    replaceSheet('KKTP', data.kktpSettings.map(function (k) {
      return [
        k.id, k.assignmentKey, k.tahunPelajaran, k.semester, k.kelas, k.kodeMapel,
        k.kktp, k.capaianPembelajaran, k.deskripsiBaik, k.deskripsiPerluBimbingan
      ];
    }));
  }
  if (Array.isArray(data.grades)) {
    replaceSheet('Nilai', data.grades.map(function (g) {
      return [
        g.id, g.assignmentKey, g.tahunPelajaran, g.semester, g.kelas, g.kodeMapel, g.pelajaran, g.namaGuru,
        g.studentId, g.namaSiswa, g.sumatif1, g.sumatif2, g.sumatif3, g.sts, g.sas,
        Boolean(g.sumatif1Saved), Boolean(g.sumatif2Saved), Boolean(g.sumatif3Saved),
        Boolean(g.stsSaved), Boolean(g.sasSaved), g.nilaiSisipan, g.capaianSisipan, g.nilaiAkhir, g.capaianAkhir
      ];
    }));
  }
  if (Array.isArray(data.attendance)) {
    replaceSheet('Absensi', data.attendance.map(function (a) {
      return [a.id, a.tanggal, a.kelas, a.studentId, a.namaSiswa, a.status, a.waliKelas];
    }));
  }
}

function hashPassword_(password, salt) {
  const usedSalt = salt || Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, usedSalt + ':' + password);
  const hex = digest.map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
  return { salt: usedSalt, hash: hex };
}

function normalizeCellValue_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  return val;
}

function sheetToObjects_(sheetName, keys) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, keys.length).getValues();
  return data.map(function (row) {
    const obj = {};
    keys.forEach(function (k, idx) {
      obj[k] = normalizeCellValue_(row[idx]);
    });
    return obj;
  });
}

function getPublicSchool() {
  setupDatabase();
  const profiles = sheetToObjects_('SettingProfil', [
    'namaSekolah', 'namaKepalaSekolah', 'nuptk', 'npsn', 'akreditasi',
    'kurikulum', 'kodePos', 'alamatSekolah', 'telp', 'logoUrl'
  ]);
  return profiles[0] || {};
}

function getPublicSchoolInfo() {
  const schoolProfile = getPublicSchool();
  const users = sheetToObjects_('Users', ['id']);
  return {
    schoolProfile: schoolProfile,
    registeredCount: users.length
  };
}

function registerUser(payload) {
  setupDatabase();
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('Users');
  const username = String(payload.username || '').trim().toLowerCase();
  const fullName = String(payload.fullName || '').trim();
  const role = payload.role === 'admin' ? 'admin' : 'guru';
  const password = String(payload.password || '');

  if (!username || username.length < 3 || !/^[a-z0-9_.-]+$/.test(username)) {
    throw new Error('Username minimal 3 karakter (huruf, angka, titik, atau garis bawah).');
  }
  if (!fullName || fullName.length < 2) {
    throw new Error('Nama lengkap wajib diisi.');
  }
  if (password.length < 4) {
    throw new Error('Password minimal 4 karakter.');
  }

  const users = sheetToObjects_('Users', ['id', 'username', 'fullName', 'role', 'salt', 'passwordHash', 'createdAt']);
  const exists = users.some(function (u) {
    return String(u.username).toLowerCase() === username && u.role === role;
  });
  if (exists) {
    throw new Error('Username tersebut sudah terdaftar untuk peran ' + role + '.');
  }

  const hashed = hashPassword_(password);
  sheet.appendRow([
    'usr_' + Utilities.getUuid().slice(0, 8),
    username,
    fullName,
    role,
    hashed.salt,
    hashed.hash,
    new Date().toISOString()
  ]);

  if (role === 'guru') {
    const guruList = sheetToObjects_('Guru', ['id', 'namaGuru', 'jenisKelamin', 'guruMapel']);
    const hasGuru = guruList.some(function (g) {
      return String(g.namaGuru).toLowerCase() === fullName.toLowerCase();
    });
    if (!hasGuru) {
      ss.getSheetByName('Guru').appendRow([
        't_' + Utilities.getUuid().slice(0, 8),
        fullName,
        'Laki-laki',
        'Umum'
      ]);
    }
  }

  return { ok: true, message: 'Pendaftaran berhasil. Silakan login menggunakan username dan password Anda.' };
}

function normalizeRole_(rawRole) {
  var r = String(rawRole || '').trim().toLowerCase();
  return r.indexOf('admin') !== -1 ? 'admin' : 'guru';
}

function verifySheetPassword_(password, salt, storedHash) {
  var passStr = String(password || '');
  var saltStr = String(salt || '').trim();
  var hashStr = String(storedHash || '').trim();
  if (!hashStr) return false;

  if (saltStr) {
    var checkWithSalt = hashPassword_(passStr, saltStr);
    if (checkWithSalt.hash.toLowerCase() === hashStr.toLowerCase()) return true;
  }

  // SHA-256 without salt if salt column is empty
  if (!saltStr && /^[0-9a-f]{64}$/i.test(hashStr)) {
    var rawDigest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, passStr);
    var rawHex = rawDigest.map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    }).join('');
    if (rawHex.toLowerCase() === hashStr.toLowerCase()) return true;
  }

  // Plain-text fallback if admin entered password directly in Spreadsheet Users sheet
  if (!/^[0-9a-f]{64}$/i.test(hashStr) && !/^[0-9a-f]{128}$/i.test(hashStr)) {
    return hashStr === passStr;
  }

  return false;
}

function loginUser(payload) {
  setupDatabase();
  const username = String(payload.username || '').trim().toLowerCase();
  const requestedRole = payload.role ? normalizeRole_(payload.role) : '';
  const password = String(payload.password || '');

  const users = sheetToObjects_('Users', ['id', 'username', 'fullName', 'role', 'salt', 'passwordHash', 'createdAt']);
  const candidates = users.filter(function (u) {
    return String(u.username || '').trim().toLowerCase() === username;
  });

  var found = null;
  if (requestedRole) {
    found = candidates.find(function (u) {
      return normalizeRole_(u.role) === requestedRole && verifySheetPassword_(password, u.salt, u.passwordHash);
    });
  }
  if (!found) {
    found = candidates.find(function (u) {
      return verifySheetPassword_(password, u.salt, u.passwordHash);
    });
  }
  if (!found) {
    throw new Error('Username, password, atau peran tidak sesuai.');
  }

  const normalizedRole = normalizeRole_(found.role);
  return {
    user: {
      id: String(found.id || ('usr_' + Utilities.getUuid().slice(0, 8))),
      username: String(found.username).trim().toLowerCase(),
      fullName: String(found.fullName || found.username).trim(),
      role: normalizedRole,
      salt: String(found.salt || ''),
      passwordHash: String(found.passwordHash || ''),
      createdAt: String(found.createdAt || new Date().toISOString())
    },
    session: {
      username: String(found.username).trim().toLowerCase(),
      fullName: String(found.fullName || found.username).trim(),
      role: normalizedRole,
      loginAt: new Date().toISOString()
    },
    database: getAllData()
  };
}

function getAllData() {
  setupDatabase();
  const students = sheetToObjects_('Siswa', ['id', 'namaSiswa', 'jenisKelamin', 'tingkat', 'rombel', 'kelas'])
    .map(function (s) {
      s.tingkat = String(s.tingkat || '7');
      s.rombel = String(s.rombel || 'A');
      s.kelas = String(s.kelas || (s.tingkat + s.rombel));
      return s;
    })
    .sort(function (a, b) { return String(a.namaSiswa).localeCompare(String(b.namaSiswa), 'id'); });

  const teachers = sheetToObjects_('Guru', ['id', 'namaGuru', 'jenisKelamin', 'guruMapel'])
    .sort(function (a, b) { return String(a.namaGuru).localeCompare(String(b.namaGuru), 'id'); });

  const subjects = sheetToObjects_('Mapel', ['id', 'kodeMapel', 'pelajaran'])
    .sort(function (a, b) { return String(a.kodeMapel).localeCompare(String(b.kodeMapel), 'id'); });

  const classes = sheetToObjects_('Kelas', ['id', 'kodeKelas', 'tingkat', 'rombel'])
    .map(function (c) {
      c.tingkat = String(c.tingkat || '');
      c.rombel = String(c.rombel || '');
      c.kodeKelas = String(c.kodeKelas || (c.tingkat + c.rombel));
      return c;
    })
    .sort(function (a, b) { return String(a.kodeKelas).localeCompare(String(b.kodeKelas), 'id'); });

  const teacherSubjects = sheetToObjects_('GuruMapel', [
    'id', 'teacherId', 'namaGuru', 'jenisKelamin', 'guruMapel', 'subjectId', 'kodeMapel', 'pelajaran', 'kelas', 'kurikulum', 'tugasTambahan'
  ]).sort(function (a, b) { return String(a.namaGuru).localeCompare(String(b.namaGuru), 'id'); });

  const homeroomTeachers = sheetToObjects_('WaliKelas', [
    'id', 'teacherId', 'namaGuru', 'jenisKelamin', 'guruMapel', 'kelas', 'rombel', 'tugasTambahan'
  ]).sort(function (a, b) { return String(a.namaGuru).localeCompare(String(b.namaGuru), 'id'); });

  const grades = sheetToObjects_('Nilai', [
    'id', 'assignmentKey', 'tahunPelajaran', 'semester', 'kelas', 'kodeMapel', 'pelajaran', 'namaGuru',
    'studentId', 'namaSiswa', 'sumatif1', 'sumatif2', 'sumatif3', 'sts', 'sas',
    'sumatif1Saved', 'sumatif2Saved', 'sumatif3Saved', 'stsSaved', 'sasSaved',
    'nilaiSisipan', 'capaianSisipan', 'nilaiAkhir', 'capaianAkhir'
  ]).map(function (g) {
    ['sumatif1', 'sumatif2', 'sumatif3', 'sts', 'sas', 'nilaiSisipan', 'nilaiAkhir'].forEach(function (field) {
      g[field] = g[field] === '' || g[field] === null || g[field] === undefined ? null : Number(g[field]);
    });
    ['sumatif1Saved', 'sumatif2Saved', 'sumatif3Saved', 'stsSaved', 'sasSaved'].forEach(function (flag) {
      g[flag] = g[flag] === true || String(g[flag]).toUpperCase() === 'TRUE';
    });
    return g;
  });

  const users = sheetToObjects_('Users', [
    'id', 'username', 'fullName', 'role', 'salt', 'passwordHash', 'createdAt'
  ]).filter(function (u) {
    return String(u.username || '').trim() !== '';
  }).map(function (u) {
    return {
      id: String(u.id || ''),
      username: String(u.username || '').trim().toLowerCase(),
      fullName: String(u.fullName || u.username || '').trim(),
      role: normalizeRole_(u.role),
      salt: String(u.salt || '').trim(),
      passwordHash: String(u.passwordHash || '').trim(),
      createdAt: String(u.createdAt || '')
    };
  });

  return {
    users: users,
    schoolProfile: getPublicSchool(),
    students: students,
    teachers: teachers,
    subjects: subjects,
    classes: classes,
    teacherSubjects: teacherSubjects,
    homeroomTeachers: homeroomTeachers,
    journals: sheetToObjects_('Jurnal', [
      'id', 'teacherUsername', 'namaGuru', 'hariTanggal', 'kelas', 'jamKe',
      'capaianPembelajaran', 'tujuanPembelajaran', 'kbm', 'refleksiDanAsesmen', 'siswaTidakHadir'
    ]),
    kktpSettings: sheetToObjects_('KKTP', [
      'id', 'assignmentKey', 'tahunPelajaran', 'semester', 'kelas', 'kodeMapel',
      'kktp', 'capaianPembelajaran', 'deskripsiBaik', 'deskripsiPerluBimbingan'
    ]).map(function (k) {
      k.kktp = Number(k.kktp) || 75;
      return k;
    }),
    grades: grades,
    attendance: sheetToObjects_('Absensi', [
      'id', 'tanggal', 'kelas', 'studentId', 'namaSiswa', 'status', 'waliKelas'
    ])
  };
}

function saveStudent(item) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('Siswa');
  const id = item.id || ('st_' + Utilities.getUuid().slice(0, 8));
  const tingkat = String(item.tingkat || '7');
  const rombel = String(item.rombel || 'A');
  const kelas = tingkat + rombel;
  const row = [id, String(item.namaSiswa || '').trim(), item.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki', tingkat, rombel, kelas];
  upsertRowById_(sheet, id, row);
  return getAllData();
}

function importStudents(rows) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('Siswa');
  if (!Array.isArray(rows) || rows.length === 0) return getAllData();
  const values = [];
  rows.forEach(function (r) {
    const nama = String(r.namaSiswa || '').trim();
    if (!nama) return;
    const jkRaw = String(r.jenisKelamin || '').toLowerCase();
    const jk = jkRaw.indexOf('p') === 0 ? 'Perempuan' : 'Laki-laki';
    const kelasRaw = String(r.kelas || '7A').toUpperCase().replace(/\s+/g, '');
    const m = kelasRaw.match(/^([789])([ABCD])$/);
    const tingkat = m ? m[1] : '7';
    const rombel = m ? m[2] : 'A';
    values.push(['st_' + Utilities.getUuid().slice(0, 8), nama, jk, tingkat, rombel, tingkat + rombel]);
  });
  if (values.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, values.length, 6).setValues(values);
  }
  return getAllData();
}

function deleteRowById(sheetName, id) {
  if (!SHEET_SCHEMA[sheetName]) {
    throw new Error('Nama sheet tidak valid.');
  }
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return getAllData();
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === String(id)) {
      sheet.deleteRow(i + 2);
    }
  }
  return getAllData();
}

function deleteAllRows(sheetName) {
  if (!SHEET_SCHEMA[sheetName] || sheetName === 'Users' || sheetName === 'SettingProfil') {
    throw new Error('Sheet tidak diizinkan untuk penghapusan massal.');
  }
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  if (sheet && sheet.getLastRow() > 1) {
    sheet.deleteRows(2, sheet.getLastRow() - 1);
  }
  if (sheetName === 'Kelas') {
    PropertiesService.getScriptProperties().setProperty('SIAPGUS_SEEDED_CLASSES', '1');
  }
  return getAllData();
}

function saveTeacher(item) {
  const sheet = getSpreadsheet_().getSheetByName('Guru');
  const id = item.id || ('t_' + Utilities.getUuid().slice(0, 8));
  upsertRowById_(sheet, id, [
    id,
    String(item.namaGuru || '').trim(),
    item.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
    String(item.guruMapel || 'Umum').trim()
  ]);
  return getAllData();
}

function importTeachers(rows) {
  const sheet = getSpreadsheet_().getSheetByName('Guru');
  if (!Array.isArray(rows) || rows.length === 0) return getAllData();
  const values = [];
  rows.forEach(function (r) {
    const nama = String(r.namaGuru || '').trim();
    if (!nama) return;
    const jkRaw = String(r.jenisKelamin || '').toLowerCase();
    const jk = jkRaw.indexOf('p') === 0 ? 'Perempuan' : 'Laki-laki';
    const mapel = String(r.guruMapel || 'Umum').trim();
    values.push(['t_' + Utilities.getUuid().slice(0, 8), nama, jk, mapel]);
  });
  if (values.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, values.length, 4).setValues(values);
  }
  return getAllData();
}

function saveSubject(item) {
  const sheet = getSpreadsheet_().getSheetByName('Mapel');
  const id = item.id || ('s_' + Utilities.getUuid().slice(0, 8));
  upsertRowById_(sheet, id, [id, String(item.kodeMapel || '').trim().toUpperCase(), String(item.pelajaran || '').trim()]);
  return getAllData();
}

function saveClassRoom(item) {
  const sheet = getSpreadsheet_().getSheetByName('Kelas');
  const tingkat = String(item.tingkat || '7');
  const rombel = String(item.rombel || 'A');
  const kode = tingkat + rombel;
  const existing = sheetToObjects_('Kelas', ['id', 'kodeKelas']).some(function (c) {
    return String(c.kodeKelas).toUpperCase() === kode.toUpperCase();
  });
  if (!item.id && existing) {
    throw new Error('Kelas ' + kode + ' sudah ada.');
  }
  const id = item.id || ('kls_' + Utilities.getUuid().slice(0, 8));
  upsertRowById_(sheet, id, [id, kode, tingkat, rombel]);
  return getAllData();
}

function saveTeacherSubject(item) {
  const sheet = getSpreadsheet_().getSheetByName('GuruMapel');
  const id = item.id || ('ts_' + Utilities.getUuid().slice(0, 8));
  upsertRowById_(sheet, id, [
    id, item.teacherId, item.namaGuru, item.jenisKelamin, item.guruMapel,
    item.subjectId, item.kodeMapel, item.pelajaran, item.kelas, item.kurikulum, item.tugasTambahan || '-'
  ]);
  return getAllData();
}

function saveHomeroom(item) {
  const sheet = getSpreadsheet_().getSheetByName('WaliKelas');
  const existing = sheetToObjects_('WaliKelas', ['id', 'teacherId', 'namaGuru', 'jenisKelamin', 'guruMapel', 'kelas']);
  const match = existing.find(function (w) { return String(w.kelas) === String(item.kelas); });
  const id = item.id || (match ? match.id : ('hr_' + Utilities.getUuid().slice(0, 8)));
  upsertRowById_(sheet, id, [
    id, item.teacherId, item.namaGuru, item.jenisKelamin, item.guruMapel,
    item.kelas, item.rombel || String(item.kelas).slice(-1), item.tugasTambahan || ('Wali Kelas ' + item.kelas)
  ]);
  return getAllData();
}

function saveSchoolProfile(profile) {
  const sheet = getSpreadsheet_().getSheetByName('SettingProfil');
  if (sheet.getLastRow() > 1) {
    sheet.deleteRows(2, sheet.getLastRow() - 1);
  }
  sheet.appendRow([
    String(profile.namaSekolah || ''),
    String(profile.namaKepalaSekolah || ''),
    String(profile.nuptk || ''),
    String(profile.npsn || ''),
    String(profile.akreditasi || 'A'),
    String(profile.kurikulum || 'Kurikulum Merdeka'),
    String(profile.kodePos || ''),
    String(profile.alamatSekolah || ''),
    String(profile.telp || ''),
    String(profile.logoUrl || '')
  ]);
  return getAllData();
}

function saveJournal(item) {
  const sheet = getSpreadsheet_().getSheetByName('Jurnal');
  const id = item.id || ('jrn_' + Utilities.getUuid().slice(0, 8));
  upsertRowById_(sheet, id, [
    id, item.teacherUsername, item.namaGuru, item.hariTanggal, item.kelas, item.jamKe,
    item.capaianPembelajaran, item.tujuanPembelajaran, item.kbm, item.refleksiDanAsesmen, item.siswaTidakHadir || 'Nihil'
  ]);
  return getAllData();
}

function saveKktp(item) {
  const sheet = getSpreadsheet_().getSheetByName('KKTP');
  const existing = sheetToObjects_('KKTP', ['id', 'assignmentKey']);
  const found = existing.find(function (k) { return String(k.assignmentKey) === String(item.assignmentKey); });
  const id = (found ? found.id : null) || item.id || ('kktp_' + Utilities.getUuid().slice(0, 8));
  upsertRowById_(sheet, id, [
    id, item.assignmentKey, item.tahunPelajaran, item.semester, item.kelas, item.kodeMapel,
    Number(item.kktp) || 75, item.capaianPembelajaran || '', item.deskripsiBaik || '', item.deskripsiPerluBimbingan || ''
  ]);
  return getAllData();
}

function saveGrades(records) {
  const sheet = getSpreadsheet_().getSheetByName('Nilai');
  records.forEach(function (g) {
    const id = g.id || (g.assignmentKey + '__' + g.studentId);
    upsertRowById_(sheet, id, [
      id, g.assignmentKey, g.tahunPelajaran, g.semester, g.kelas, g.kodeMapel, g.pelajaran, g.namaGuru,
      g.studentId, g.namaSiswa,
      g.sumatif1 === null || g.sumatif1 === undefined ? '' : g.sumatif1,
      g.sumatif2 === null || g.sumatif2 === undefined ? '' : g.sumatif2,
      g.sumatif3 === null || g.sumatif3 === undefined ? '' : g.sumatif3,
      g.sts === null || g.sts === undefined ? '' : g.sts,
      g.sas === null || g.sas === undefined ? '' : g.sas,
      Boolean(g.sumatif1Saved), Boolean(g.sumatif2Saved), Boolean(g.sumatif3Saved),
      Boolean(g.stsSaved), Boolean(g.sasSaved),
      g.nilaiSisipan === null || g.nilaiSisipan === undefined ? '' : g.nilaiSisipan,
      g.capaianSisipan || '',
      g.nilaiAkhir === null || g.nilaiAkhir === undefined ? '' : g.nilaiAkhir,
      g.capaianAkhir || ''
    ]);
  });
  return getAllData();
}

function saveAttendance(item) {
  const sheet = getSpreadsheet_().getSheetByName('Absensi');
  const id = item.tanggal + '__' + item.kelas + '__' + item.studentId;
  upsertRowById_(sheet, id, [
    id, item.tanggal, item.kelas, item.studentId, item.namaSiswa, item.status, item.waliKelas
  ]);
  return getAllData();
}

function upsertRowById_(sheet, id, values) {
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) {
        sheet.getRange(i + 2, 1, 1, values.length).setValues([values]);
        return;
      }
    }
  }
  sheet.appendRow(values);
}
