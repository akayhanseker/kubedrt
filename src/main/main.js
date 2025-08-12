const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('node:path');
const { exec } = require('child_process');
const fs = require('fs');
const { spawn } = require('child_process');
const net = require('net');
const http = require('http');
const https = require('https');

// Yardımcı: promisified exec
function tryExec(command) {
  return new Promise((resolve) => {
    exec(command, { windowsHide: true }, (error, stdout, stderr) => {
      resolve({ error, stdout, stderr, combined: `${stdout || ''}${stderr || ''}` });
    });
  });
}

async function getKubectlOutput() {
  const candidates = [
    'kubectl version --client --short',
    'kubectl version --client=true --short=true',
    'kubectl version --client',
    'kubectl version --client=true',
    'kubectl version --output=yaml',
    'kubectl version'
  ];

  for (const cmd of candidates) {
    const { error, combined } = await tryExec(cmd);
    if (!error && combined) {
      return { installed: true, output: combined };
    }
  }
  return { installed: false, output: '' };
}

async function hasWinget() {
  const { error } = await tryExec('winget --version');
  return !error;
}

async function installWithWinget(id, displayName) {
  const baseFlags = '--silent --accept-source-agreements --accept-package-agreements -e';

  async function attempt(cmd) {
    mainWindow?.webContents.send('log', `[Kurulum] ${displayName} komut: ${cmd}`);
    const { error, combined } = await tryExec(cmd);
    if (error) {
      mainWindow?.webContents.send('log', `[Kurulum] (${displayName}) komut çıktısı: ${combined?.trim()}`);
    }
    return { ok: !error, combined, err: error };
  }

  // 1) Önce user scope
  let cmd = `winget install --id ${id} ${baseFlags} --scope user`;
  mainWindow?.webContents.send('log', `[Kurulum] ${displayName} kurulumu başlıyor...`);
  let r = await attempt(cmd);
  if (r.ok) {
    mainWindow?.webContents.send('log', `[Kurulum] ${displayName} (user scope) tamamlandı.`);
    return { success: true, output: r.combined };
  }

  // 2) Kaynakları güncelle ve tekrar dene (user)
  mainWindow?.webContents.send('log', `[Kurulum] winget kaynakları güncelleniyor...`);
  await tryExec('winget source update');
  r = await attempt(cmd);
  if (r.ok) {
    mainWindow?.webContents.send('log', `[Kurulum] ${displayName} (user scope, source update sonrası) tamamlandı.`);
    return { success: true, output: r.combined };
  }

  // 3) machine scope dene (yönetici gerekebilir)
  cmd = `winget install --id ${id} ${baseFlags} --scope machine`;
  r = await attempt(cmd);
  if (r.ok) {
    mainWindow?.webContents.send('log', `[Kurulum] ${displayName} (machine scope) tamamlandı.`);
    return { success: true, output: r.combined };
  }

  mainWindow?.webContents.send('log', `[Kurulum] ${displayName} kurulumu HATA: ${r.err?.message || 'bilinmeyen hata'}`);
  return { success: false, output: r.combined, error: r.err?.message };
}

// Python için python.org sessiz kurulum fallback (x64)
async function installPythonFallback() {
  try {
    const temp = process.env.TEMP || process.env.TMP || 'C:/Windows/Temp';
    const url = 'https://www.python.org/ftp/python/3.13.6/python-3.13.6-amd64.exe';
    const installer = path.join(temp, 'python-installer.exe');
    mainWindow?.webContents.send('log', `[Kurulum] Python (fallback) indiriliyor: ${url}`);
    const dlCmd = `powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -Uri '${url}' -OutFile '${installer}'"`;
    let { error, combined } = await tryExec(dlCmd);
    if (error) {
      mainWindow?.webContents.send('log', `[Kurulum] Python indirme HATA: ${combined?.trim()}`);
      return { success: false, output: combined, error: error.message };
    }

    // Sessiz kurulum + PATH ekle
    const installCmd = `"${installer}" /quiet InstallAllUsers=1 PrependPath=1 Include_test=0`;
    mainWindow?.webContents.send('log', `[Kurulum] Python (fallback) sessiz kurulum başlıyor...`);
    ({ error, combined } = await tryExec(installCmd));
    if (error) {
      mainWindow?.webContents.send('log', `[Kurulum] Python (fallback) kurulum HATA: ${combined?.trim()}`);
      return { success: false, output: combined, error: error.message };
    }

    mainWindow?.webContents.send('log', `[Kurulum] Python (fallback) kurulum tamamlandı.`);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function detectPython() {
  // 1) python -V
  let r = await tryExec('python -V');
  if (!r.error && r.combined) {
    return { installed: true, version: parseVersion('python', r.combined), raw: r.combined.trim() };
  }
  // 2) py -V (Windows Python Launcher)
  r = await tryExec('py -V');
  if (!r.error && r.combined) {
    return { installed: true, version: parseVersion('python', r.combined), raw: r.combined.trim() };
  }
  // 3) py -0p ile yüklü yolları öğren ve ilkiyle -V dene
  r = await tryExec('py -0p');
  const lines = r.combined?.split(/\r?\n/).map(s => s.trim()).filter(Boolean) || [];
  if (lines.length > 0) {
    const candidate = lines[0].replace(/"/g, '');
    const vr = await tryExec(`"${candidate}" -V`);
    if (!vr.error && vr.combined) {
      return { installed: true, version: parseVersion('python', vr.combined), raw: vr.combined.trim() };
    }
  }
  return { installed: false, version: null, raw: r.combined?.trim() || '' };
}

const WINGET_IDS = {
  python: { id: 'Python.Python.3', name: 'Python' },
  git: { id: 'Git.Git', name: 'Git' },
  terraform: { id: 'Hashicorp.Terraform', name: 'Terraform' },
  kubectl: { id: 'Kubernetes.kubectl', name: 'kubectl' },
};

// Ana pencere referansını global tutuyoruz
let mainWindow;
let cachedPythonExe = null;
let healthInterval = null;
let terraformChild = null;
let pullChild = null;

function createWindow() {
  // Ana pencereyi oluştur
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'KubeDRT – Kubernetes Disaster Recovery Tool',
    webPreferences: {
      nodeIntegration: false, // Güvenlik için false
      contextIsolation: true, // Güvenlik için true
      preload: path.join(__dirname, '../preload/preload.js')
    },
    // Uygulama penceresi ikonu (Windows için .ico önerilir)
    icon: path.join(__dirname, '../renderer/assets/KubeDRT.ico'),
    titleBarStyle: 'default',
    show: false, // Pencere hazır olana kadar gizle
    autoHideMenuBar: true // Menü çubuğunu gizle
  });

  // HTML dosyasını yükle
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  
  // Pencere hazır olduğunda göster
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Geliştirme araçlarını aç (sadece development'ta)
  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools();
  }

  // Pencere kapatıldığında referansı temizle
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Uygulama hazır olduğunda pencereyi oluştur
app.whenReady().then(() => {
  createWindow();

  // macOS'ta dock'tan tıklandığında pencereyi yeniden aç
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Tüm pencereler kapatıldığında uygulamayı kapat
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC (Inter-Process Communication) handlers
// Bu fonksiyonlar renderer process'ten gelen mesajları işler

// Bağımlılıkları kontrol et
ipcMain.handle('check-dependencies', async () => {
  console.log('Bağımlılık kontrolü başlatılıyor...');
  return checkDependencies();
});

// Eksik bağımlılıkları kur
ipcMain.handle('install-missing-dependencies', async () => {
  mainWindow?.webContents.send('log', 'Eksik bağımlılıklar kontrol ediliyor...');
  const wingetAvailable = await hasWinget();
  if (!wingetAvailable) {
    const msg = 'winget bulunamadı. Lütfen Microsoft Store üzerinden "App Installer" kurun ve tekrar deneyin.';
    mainWindow?.webContents.send('log', msg);
    return { success: false, message: msg };
  }

  const current = await checkDependencies();
  const missing = Object.entries(current)
    .filter(([, v]) => !v.installed)
    .map(([k]) => k);

  if (missing.length === 0) {
    mainWindow?.webContents.send('log', 'Eksik bağımlılık yok.');
    return { success: true, installed: [], alreadyOk: true };
  }

  const results = {};
  for (const dep of missing) {
    if (!WINGET_IDS[dep]) continue;
    const { id, name } = WINGET_IDS[dep];
    // Önce winget ile dene
    const wingetRes = await installWithWinget(id, name);
    results[dep] = wingetRes;

    // Python özel fallback
    if (dep === 'python' && !wingetRes.success) {
      mainWindow?.webContents.send('log', '[Kurulum] Python winget başarısız. python.org fallback denenecek...');
      const fb = await installPythonFallback();
      results[dep] = fb;
    }
  }

  // Kurulum sonrası tekrar doğrula
  const after = await checkDependencies();
  return { success: true, results, after };
});

// Python scriptini çalıştır
ipcMain.handle('run-python-script', async (event, scriptPath, args) => {
  console.log('Python script çalıştırılıyor:', scriptPath);
  return runPythonScript(scriptPath, args);
});

// Terraform komutunu çalıştır
ipcMain.handle('run-terraform', async (event, command, args) => {
  console.log('Terraform komutu çalıştırılıyor:', command);
  return runTerraform(command, args);
});

// Dosya seçme dialog'u
ipcMain.handle('select-file', async (event, options) => {
  const result = await dialog.showOpenDialog(mainWindow, options);
  return result;
});

// Healthcheck başlat/durdur
  ipcMain.handle('healthcheck-start', async (_e, { ip, intervalSeconds }) => {
  try {
    if (!ip) return { success: false, error: 'IP gerekli' };
    if (healthInterval) { try { clearTimeout(healthInterval); } catch { try { clearInterval(healthInterval); } catch {} } healthInterval = null; }
    const period = Math.max(2, Number(intervalSeconds) || 10) * 1000;
    // Kontrol zaman aşımı: periyot - 1s aralığında, en az 2s, en fazla 15s
    const checkTimeoutMs = Math.max(2000, Math.min(15000, period - 1000));
    mainWindow?.webContents.send('health-log', `Healthcheck başlatıldı (${ip}, ${Math.round(period/1000)}s)`);

    async function doPing(host) {
      const cmd = `ping -n 1 -w ${checkTimeoutMs} ${host}`;
      const { error, stdout } = await tryExec(cmd);
      if (error) return { up: false, detail: 'timeout/hata' };
      const ok = /TTL=\d+/i.test(stdout) || /Reply from/i.test(stdout);
      return { up: ok, detail: ok ? 'yanıt alındı' : 'yanıt yok' };
    }

    // Tanı amaçlı: mod ve hedef bilgisi
    try {
      const meta = checkMode === 'http' ? `url=${parsedUrl}` : (checkMode === 'tcp' ? `host=${parsedHost}:${parsedPort}` : `host=${parsedHost}`);
      mainWindow?.webContents.send('health-log', `Check mode=${checkMode} timeout=${checkTimeoutMs}ms target=${meta}`);
    } catch {}

    function doTcp(host, port, timeoutMs = checkTimeoutMs) {
      return new Promise((resolve) => {
        const socket = new net.Socket();
        let done = false;
        const finish = (up, detail) => { if (done) return; done = true; socket.destroy(); resolve({ up, detail }); };
        socket.setTimeout(timeoutMs);
        socket.once('connect', () => finish(true, 'TCP connect OK'));
        socket.once('timeout', () => finish(false, 'timeout'));
        socket.once('error', (err) => finish(false, err.code || err.message));
        socket.connect(Number(port), host);
      });
    }

    function doHttp(urlStr, timeoutMs = checkTimeoutMs) {
      return new Promise((resolve) => {
        try {
          const u = new URL(urlStr);
          const isHttps = u.protocol === 'https:';
          const lib = isHttps ? https : http;
          const options = {
            hostname: u.hostname,
            port: u.port || (isHttps ? 443 : 80),
            path: u.pathname + (u.search || ''),
            method: 'GET',
            rejectUnauthorized: false,
            agent: isHttps ? new https.Agent({ rejectUnauthorized: false }) : undefined,
          };
          const req = lib.request(options, (res) => {
            const up = res.statusCode && res.statusCode < 500;
            resolve({ up, detail: `HTTP ${res.statusCode}` });
            res.resume();
          });
          // İstek zaman aşımı
          req.setTimeout(timeoutMs, () => { req.destroy(new Error('timeout')); });
          req.on('error', (err) => resolve({ up: false, detail: err.message }));
          req.end();
        } catch (e) {
          resolve({ up: false, detail: e.message });
        }
      });
    }

    // Hangi check türü?
    let checkMode = 'ping';
    let parsedHost = ip;
    let parsedPort = null;
    let parsedUrl = null;
    if (/^https?:\/\//i.test(ip)) {
      checkMode = 'http';
      parsedUrl = ip;
    } else if (/^\[?[0-9a-f:.]+\]?\:\d+$/i.test(ip) || /:[0-9]+$/.test(ip)) { // host:port
      checkMode = 'tcp';
      const m = ip.match(/^\[?([^\]]+)\]?:([0-9]+)$/); // destek: [ipv6]:port veya host:port
      if (m) { parsedHost = m[1]; parsedPort = m[2]; }
    } else {
      // Sadece host/IP ise ping
      checkMode = 'ping';
    }

    async function tickOnce() {
      const ts = new Date().toLocaleTimeString();
      try {
        let res;
        if (checkMode === 'http') {
          res = await doHttp(parsedUrl);
        } else if (checkMode === 'tcp') {
          res = await doTcp(parsedHost, parsedPort);
        } else {
          res = await doPing(parsedHost);
        }
        mainWindow?.webContents.send('health-log', `[${ts}] ${res.up ? 'UP' : 'DOWN'} - ${res.detail}`);
      } catch (e) {
        mainWindow?.webContents.send('health-log', `[${ts}] DOWN - ${e.message}`);
      }
    }
    // İlk ölçümü hemen yap, sonra periyodik ölçümlere geç
    tickOnce();
    // setInterval yerine self-scheduling setTimeout kullan ki overlap olmasın
    async function schedule() {
      try { await tickOnce(); } catch {}
      healthInterval = setTimeout(schedule, period);
    }
    healthInterval = setTimeout(schedule, period);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('healthcheck-stop', async () => {
  if (healthInterval) {
    clearTimeout(healthInterval);
    healthInterval = null;
    mainWindow?.webContents.send('health-log', 'Healthcheck durduruldu');
  }
  return { success: true };
});

function resolveTerraformPath(...parts) {
  const base = app.isPackaged ? process.resourcesPath : path.join(__dirname, '../backend');
  return path.join(base, 'terraform', ...parts);
}

function getUserDataPath(...parts) {
  try {
    return path.join(app.getPath('userData'), ...parts);
  } catch {
    // Çok nadir: app.getPath kullanılabilir değilse TEMP kullan
    return path.join(process.env.TEMP || 'C:/Windows/Temp', ...parts);
  }
}

function hasTfFiles(dir) {
  try {
    const items = fs.readdirSync(dir);
    return items.some((n) => /\.tf$/i.test(n));
  } catch {
    return false;
  }
}

async function copyDirRecursive(src, dest) {
  await fs.promises.mkdir(dest, { recursive: true }).catch(() => {});
  if (fs.promises.cp) {
    // Node 16+ destekler
    await fs.promises.cp(src, dest, { recursive: true, force: true });
    return;
  }
  // Geriye dönük basit kopyalama
  const items = await fs.promises.readdir(src, { withFileTypes: true });
  for (const it of items) {
    const s = path.join(src, it.name);
    const d = path.join(dest, it.name);
    if (it.isDirectory()) {
      await copyDirRecursive(s, d);
    } else if (it.isFile()) {
      await fs.promises.copyFile(s, d).catch(() => {});
    }
  }
}

async function prepareTerraformWorkdir() {
  const src = resolveTerraformPath();
  const dest = getUserDataPath('terraform-work');
  try {
    // Eğer hedefte .tf yoksa ya da boşsa kaynakları kopyala
    if (!hasTfFiles(dest)) {
      await copyDirRecursive(src, dest);
    }
  } catch (e) {
    // Kopyalama hatası olsa bile devam etmeyi dene
  }
  return dest;
}

function streamChild(child, channel) {
  const decode = (buf) => {
    try { return buf.toString('utf8'); } catch { return buf.toString(); }
  };
  child.stdout.on('data', (d) => mainWindow?.webContents.send(channel, decode(d).trim()));
  child.stderr.on('data', (d) => mainWindow?.webContents.send(channel, decode(d).trim()));
}

function waitChild(child, channel) {
  return new Promise((resolve) => {
    let resolved = false;
    const safeResolve = (code, errMsg) => {
      if (resolved) return; resolved = true;
      if (typeof code === 'number') {
        resolve(code);
      } else {
        mainWindow?.webContents.send(channel, `[Hata] Süreç başlatılamadı: ${errMsg || 'bilinmeyen hata'}`);
        // Özel kod: -1 hata
        resolve(-1);
      }
    };
    child.once('close', (code) => safeResolve(code));
    child.once('error', (err) => safeResolve(undefined, err?.message || String(err)));
  });
}

async function ensurePythonModules(pythonExe, modules, channel = 'log') {
  // pip var mı?
  let r = await tryExec(`"${pythonExe}" -m pip --version`);
  if (r.error) {
    mainWindow?.webContents.send(channel, '[PyDeps] pip bulunamadı, ensurepip ile kuruluyor...');
    await tryExec(`"${pythonExe}" -m ensurepip --upgrade`);
    await tryExec(`"${pythonExe}" -m pip install --upgrade pip --user`);
  }

  for (const { importName, pipName } of modules) {
    const check = await tryExec(`"${pythonExe}" -c "import ${importName}"`);
    if (check.error) {
      mainWindow?.webContents.send(channel, `[PyDeps] '${importName}' modülü eksik, kuruluyor: ${pipName}`);
      const inst = await tryExec(`"${pythonExe}" -m pip install -U ${pipName} --user`);
      if (inst.error) {
        mainWindow?.webContents.send(channel, `[PyDeps] Kurulum HATA (${pipName}): ${inst.combined?.trim()}`);
        return false;
      }
      mainWindow?.webContents.send(channel, `[PyDeps] Kurulum tamam: ${pipName}`);
    }
  }
  return true;
}

function findTerraformWorkDir() {
  const base = resolveTerraformPath();
  const candidateAnkara = path.join(base, 'envs', 'ankara');
  if (fs.existsSync(candidateAnkara) && hasTfFiles(candidateAnkara)) {
    return candidateAnkara;
  }
  if (hasTfFiles(base)) {
    return base;
  }
  // Fallback: first subdir with .tf
  try {
    const subs = fs.readdirSync(base).map((n) => path.join(base, n)).filter((p) => {
      try { return fs.statSync(p).isDirectory() && hasTfFiles(p); } catch { return false; }
    });
    if (subs.length > 0) return subs[0];
  } catch {}
  return base;
}

ipcMain.handle('terraform-start', async (_e, { envName, accessKey, secretKey }) => {
  try {
    // Terraform mevcut mu? Yoksa hiç başlamadan bilgi ver
    const tv = await tryExec('terraform -version');
    if (tv.error) {
      mainWindow?.webContents.send('terraform-log', 'Terraform bulunamadı. Lütfen Sistem Gereksinimleri kartından kurun ve PATH’e eklendiğinden emin olun.');
      return { success: false, error: 'terraform not found in PATH' };
    }
    // Yazılabilir çalışma dizinini hazırla (userData altında kopya)
    const srcDir = findTerraformWorkDir();
    const workDir = await prepareTerraformWorkdir();
    // Kaynakla hedef farklıysa minimal bilgi notu
    if (workDir !== srcDir) {
      mainWindow?.webContents.send('terraform-log', `Terraform kaynak dizini: ${srcDir}`);
    }
    const tfEnv = {
      ...process.env,
      // Huawei Cloud Terraform provider env değişkenleri
      HUAWEICLOUD_ACCESS_KEY: accessKey || '',
      HUAWEICLOUD_SECRET_KEY: secretKey || '',
      // Eski/alternatif isimler olasıysa ikisini de set edelim (zararı yok)
      HW_ACCESS_KEY: accessKey || '',
      HW_SECRET_KEY: secretKey || ''
    };
    mainWindow?.webContents.send('terraform-log', `Terraform çalışma dizini: ${workDir}`);

    // init
    mainWindow?.webContents.send('terraform-log', 'terraform init başlıyor...');
    let child = spawn('terraform', ['init'], { cwd: workDir, env: tfEnv, windowsHide: true });
    streamChild(child, 'terraform-log');
    const initCode = await waitChild(child, 'terraform-log');
    if (initCode !== 0) return { success: false, error: `init exit ${initCode}` };

    // plan
    mainWindow?.webContents.send('terraform-log', 'terraform plan başlıyor...');
    child = spawn('terraform', ['plan', '-out=plan.tfplan'], { cwd: workDir, env: tfEnv, windowsHide: true });
    streamChild(child, 'terraform-log');
    const planCode = await waitChild(child, 'terraform-log');
    if (planCode !== 0) return { success: false, error: `plan exit ${planCode}` };

    // apply
    mainWindow?.webContents.send('terraform-log', 'terraform apply başlıyor...');
    terraformChild = spawn('terraform', ['apply', '-auto-approve', 'plan.tfplan'], { cwd: workDir, env: tfEnv, windowsHide: true });
    streamChild(terraformChild, 'terraform-log');
    const applyCode = await waitChild(terraformChild, 'terraform-log');
    terraformChild = null;
    if (applyCode !== 0) return { success: false, error: `apply exit ${applyCode}` };

    // Terraform apply sonrası kubeconfig dosyasını kullanıcı çalışma dizininden al
    const kubeconfigPath = path.join(workDir, 'kubeconfig.yaml');
    mainWindow?.webContents.send('terraform-log', `kubeconfig üretildi: ${kubeconfigPath}`);

    return { success: true, kubeconfigPath };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('terraform-stop', async () => {
  try {
    if (terraformChild) {
      terraformChild.kill('SIGINT');
      terraformChild = null;
      mainWindow?.webContents.send('terraform-log', 'Terraform süreçleri durduruldu');
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('terraform-destroy', async (_e, { accessKey, secretKey }) => {
  try {
    // Terraform mevcut mu?
    const tv = await tryExec('terraform -version');
    if (tv.error) {
      mainWindow?.webContents.send('terraform-log', 'Terraform bulunamadı. Lütfen Sistem Gereksinimleri kartından kurun ve PATH’e eklendiğinden emin olun.');
      return { success: false, error: 'terraform not found in PATH' };
    }
    const workDir = await prepareTerraformWorkdir();
    const tfEnv = {
      ...process.env,
      HUAWEICLOUD_ACCESS_KEY: accessKey || '',
      HUAWEICLOUD_SECRET_KEY: secretKey || '',
      HW_ACCESS_KEY: accessKey || '',
      HW_SECRET_KEY: secretKey || ''
    };
    mainWindow?.webContents.send('terraform-log', `terraform destroy başlıyor...`);
    const child = spawn('terraform', ['destroy', '-auto-approve'], { cwd: workDir, env: tfEnv, windowsHide: true });
    streamChild(child, 'terraform-log');
    const code = await waitChild(child, 'terraform-log');
    if (code !== 0) return { success: false, error: `destroy exit ${code}` };
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// GitHub -> CCE (Pull/Deploy) başlat
ipcMain.handle('pull-start', async (_e, { githubRepoUrl, kubeconfigPath }) => {
  try {
    if (!githubRepoUrl || !kubeconfigPath) {
      return { success: false, error: 'Gerekli parametreler eksik' };
    }
    // KUBECONFIG env set (User + opsiyonel Machine)
    await setUserEnvVarPowerShell('KUBECONFIG', kubeconfigPath);
    mainWindow?.webContents.send('pull-log', `[Env] KUBECONFIG=${kubeconfigPath}`);
    const m = await setMachineEnvVarPowerShell('KUBECONFIG', kubeconfigPath);
    if (!m.error) {
      mainWindow?.webContents.send('pull-log', `[Env] (Machine) KUBECONFIG ayarlama denemesi gönderildi (yönetici isteği çıkabilir)`);
    }

    const pythonExe = await resolvePythonExecutable();
    if (!pythonExe) {
      mainWindow?.webContents.send('pull-log', 'Python bulunamadı veya PATH’e ekli değil.');
      return { success: false, error: 'Python executable not found' };
    }

    // Python modüllerini garanti altına al (yaml -> PyYAML)
    const ok = await ensurePythonModules(pythonExe, [
      { importName: 'yaml', pipName: 'pyyaml' }
    ], 'pull-log');
    if (!ok) {
      return { success: false, error: 'Gerekli Python bağımlılıkları kurulamadı' };
    }

    const scriptPath = app.isPackaged
      ? resolveResourcePath('python', 'KubeMigration/kube-migration-git-pull.py')
      : path.join(__dirname, '../backend/python', 'KubeMigration/kube-migration-git-pull.py');

    const envVars = {
      ...process.env,
      REPO_REMOTE: githubRepoUrl,
      // Pull/Deploy klon/çıkışlarını yazılabilir dizine al
      REPO_DIR: getUserDataPath('restore_output'),
      KUBECONFIG: kubeconfigPath,
      RUN_ONCE: '1',
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1'
    };

    mainWindow?.webContents.send('pull-log', `[Script] Çalıştırılıyor: ${scriptPath}`);
    pullChild = spawn(pythonExe, [scriptPath], { env: envVars, windowsHide: true });
    streamChild(pullChild, 'pull-log');
    pullChild.on('close', (code) => {
      mainWindow?.webContents.send('pull-log', `[Script] Çıkış kodu: ${code}`);
      pullChild = null;
    });
    pullChild.on('error', (err) => {
      mainWindow?.webContents.send('pull-log', `[Script] Çalıştırma hatası: ${err.message}`);
      pullChild = null;
    });
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// Pull/Deploy durdur
ipcMain.handle('pull-stop', async () => {
  try {
    if (pullChild) {
      pullChild.kill('SIGINT');
      pullChild = null;
      mainWindow?.webContents.send('pull-log', 'Pull/Deploy süreci durduruldu');
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// Çıktıdan sürüm numarasını ayıklar
function parseVersion(dep, output) {
  const text = (output || '').toString();
  switch (dep) {
    case 'python': {
      const m = text.match(/Python\s+([0-9]+(?:\.[0-9]+){1,2})/i);
      return m ? `v${m[1]}` : null;
    }
    case 'git': {
      const m = text.match(/git\s+version\s+([0-9][^\s]*)/i);
      return m ? `v${m[1]}` : null;
    }
    case 'terraform': {
      const m = text.match(/Terraform\s+v?([0-9]+(?:\.[0-9]+){1,2})/i);
      return m ? `v${m[1]}` : null;
    }
    case 'kubectl': {
      const m = text.match(/v(\d+\.[\d\.]+)/i);
      return m ? `v${m[1]}` : null;
    }
    default: {
      const m = text.match(/v?([0-9]+(?:\.[0-9]+){1,2})/i);
      return m ? `v${m[1]}` : null;
    }
  }
}

// Sistem bağımlılıklarını kontrol eden fonksiyon
async function checkDependencies() {
  const results = {};

  // python (güçlü tespit)
  {
    const py = await detectPython();
    results.python = {
      installed: py.installed,
      version: py.version,
      rawOutput: py.raw,
      error: py.installed ? null : 'python not found',
    };
  }

  // git
  {
    const { error, combined } = await tryExec('git --version');
    results.git = {
      installed: !error,
      version: !error ? parseVersion('git', combined) : null,
      rawOutput: combined?.trim() || '',
      error: error ? error.message : null,
    };
  }

  // terraform
  {
    const { error, combined } = await tryExec('terraform --version');
    results.terraform = {
      installed: !error,
      version: !error ? parseVersion('terraform', combined) : null,
      rawOutput: combined?.trim() || '',
      error: error ? error.message : null,
    };
  }

  // kubectl (fallback zinciri)
  {
    const info = await getKubectlOutput();
    results.kubectl = {
      installed: info.installed,
      version: info.installed ? parseVersion('kubectl', info.output) : null,
      rawOutput: info.output?.trim() || '',
      error: info.installed ? null : 'kubectl not found or version flags unsupported',
    };
  }

  console.log('Bağımlılık kontrolü tamamlandı:', results);
  return results;
}

// Python scriptini çalıştıran fonksiyon
function runPythonScript(scriptPath, args) {
  return new Promise((resolve, reject) => {
    const command = `python "${scriptPath}" ${args.join(' ')}`;
    console.log('Çalıştırılan komut:', command);
    
    exec(command, (error, stdout, stderr) => {
      if (error) {
        console.error('Python script hatası:', error);
        reject({ 
          error: error.message, 
          stderr: stderr,
          command: command 
        });
      } else {
        console.log('Python script başarılı:', stdout);
        resolve({ 
          success: true, 
          output: stdout,
          command: command 
        });
      }
    });
  });
}

function resolveResourcePath(...parts) {
  const base = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
  return path.join(base, ...parts);
}

function setUserEnvVarPowerShell(name, value) {
  const ps = `powershell -NoProfile -ExecutionPolicy Bypass -Command "[System.Environment]::SetEnvironmentVariable(\"${name}\", \"${value}\", [System.EnvironmentVariableTarget]::User)"`;
  return tryExec(ps);
}

function setMachineEnvVarPowerShell(name, value) {
  // UAC ile yönetici yükseltmesi isteyerek Machine scope'a yazar
  const escaped = value.replace(/`/g, '``').replace(/"/g, '``"');
  const inner = `[System.Environment]::SetEnvironmentVariable(\"${name}\", \"${escaped}\", [System.EnvironmentVariableTarget]::Machine)`;
  const cmd = `powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process PowerShell -Verb RunAs -ArgumentList '-NoProfile -ExecutionPolicy Bypass -Command ${inner}'"`;
  return tryExec(cmd);
}

async function resolvePythonExecutable() {
  if (cachedPythonExe && fs.existsSync(cachedPythonExe)) return cachedPythonExe;

  // 1) python -c "import sys;print(sys.executable)"
  let r = await tryExec('python -c "import sys,os;print(sys.executable)"');
  const p1 = (r.stdout || r.combined || '').toString().trim();
  if (!r.error && p1 && fs.existsSync(p1)) {
    cachedPythonExe = p1;
    return cachedPythonExe;
  }

  // 2) py -3 -c ...
  r = await tryExec('py -3 -c "import sys;print(sys.executable)"');
  const p2 = (r.stdout || r.combined || '').toString().trim().replace(/\r/g, '');
  if (!r.error && p2 && fs.existsSync(p2)) {
    cachedPythonExe = p2;
    return cachedPythonExe;
  }

  // 3) py -0p listesi
  r = await tryExec('py -0p');
  const lines = (r.combined || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  for (const line of lines) {
    const exe = line.replace(/^\-\s*/, '').replace(/"/g, '');
    if (exe && fs.existsSync(exe)) {
      cachedPythonExe = exe;
      return cachedPythonExe;
    }
  }

  // 4) Son çare: 'python' adıyla dene (PATH’e eklenmiş olabilir)
  const probe = await tryExec('python -V');
  if (!probe.error) {
    cachedPythonExe = 'python';
    return cachedPythonExe;
  }

  return null;
}

async function runPythonScriptStreamed(scriptRelPath, envVars = {}) {
  const scriptPath = app.isPackaged
    ? resolveResourcePath('python', scriptRelPath)
    : path.join(__dirname, '../backend/python', scriptRelPath);

  mainWindow?.webContents.send('log', `[Script] Çalıştırılıyor: ${scriptPath}`);

  const childEnv = { ...process.env, ...envVars };
  const pythonExe = await resolvePythonExecutable();
  if (!pythonExe) {
    mainWindow?.webContents.send('log', 'Python bulunamadı veya PATH’e ekli değil.');
    return { code: 9009, stdout: '', stderr: 'Python executable not found' };
  }
  mainWindow?.webContents.send('log', `[Script] Python: ${pythonExe}`);
  const child = spawn(pythonExe, [scriptPath], { env: childEnv, windowsHide: true });

  let allStdout = '';
  let allStderr = '';

  child.stdout.on('data', (data) => {
    const msg = data.toString();
    allStdout += msg;
    mainWindow?.webContents.send('log', msg.trim());
  });
  child.stderr.on('data', (data) => {
    const msg = data.toString();
    allStderr += msg;
    mainWindow?.webContents.send('log', msg.trim());
  });

  return new Promise((resolve) => {
    child.on('close', (code) => {
      mainWindow?.webContents.send('log', `[Script] Çıkış kodu: ${code}`);
      resolve({ code, stdout: allStdout, stderr: allStderr });
    });
    child.on('error', (err) => {
      mainWindow?.webContents.send('log', `[Script] Çalıştırma hatası: ${err.message}`);
      resolve({ code: -1, stdout: allStdout, stderr: `${allStderr}\n${err.message}` });
    });
  });
}

ipcMain.handle('run-git-push', async (_e, { githubRepoUrl, kubeconfigPath }) => {
  try {
    if (!githubRepoUrl || !kubeconfigPath) {
      return { success: false, error: 'Gerekli parametreler eksik' };
    }

    // KUBECONFIG User env olarak ayarla
    await setUserEnvVarPowerShell('KUBECONFIG', kubeconfigPath);
    mainWindow?.webContents.send('log', `[Env] KUBECONFIG=${kubeconfigPath}`);

    // İsteğe bağlı: Machine scope denemesi (UAC prompt çıkabilir)
    const m = await setMachineEnvVarPowerShell('KUBECONFIG', kubeconfigPath);
    if (!m.error) {
      mainWindow?.webContents.send('log', `[Env] (Machine) KUBECONFIG ayarlama denemesi gönderildi (yönetici izin isteyebilir)`);
    } else {
      mainWindow?.webContents.send('log', `[Env] (Machine) KUBECONFIG ayarlama başarısız veya reddedildi: ${m.error.message || m.error}`);
    }

    // Script için env
    const envVars = {
      REPO_REMOTE: githubRepoUrl,
      // Çıktıları yazılabilir dizine al
      REPO_DIR: getUserDataPath('kube-migration-output'),
      // Çocuk prosese doğrudan geçir ki anında etkili olsun
      KUBECONFIG: kubeconfigPath,
      RUN_ONCE: '1',
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1'
    };

  const res = await runPythonScriptStreamed('KubeMigration/kube-migration-git-push.py', envVars);
    if (res.code !== 0) {
      return { success: false, error: `Script exit code ${res.code}`, stdout: res.stdout, stderr: res.stderr };
    }
    return { success: true, stdout: res.stdout };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Terraform komutunu çalıştıran fonksiyon
function runTerraform(command, args) {
  return new Promise((resolve, reject) => {
    const fullCommand = `terraform ${command} ${args.join(' ')}`;
    console.log('Terraform komutu:', fullCommand);
    
    exec(fullCommand, (error, stdout, stderr) => {
      if (error) {
        console.error('Terraform hatası:', error);
        reject({ 
          error: error.message, 
          stderr: stderr,
          command: fullCommand 
        });
      } else {
        console.log('Terraform başarılı:', stdout);
        resolve({ 
          success: true, 
          output: stdout,
          command: fullCommand 
        });
      }
    });
  });
}

// Hata yakalama
process.on('uncaughtException', (error) => {
  console.error('Yakalanmamış hata:', error);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('İşlenmemiş promise reddi:', reason);
}); 