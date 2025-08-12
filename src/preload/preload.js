const { contextBridge, ipcRenderer } = require('electron');

// contextBridge ile güvenli API'yi expose ediyoruz
// Bu sayede renderer process sadece belirlediğimiz fonksiyonlara erişebilir
contextBridge.exposeInMainWorld('electronAPI', {
  // Bağımlılık kontrolü
  checkDependencies: () => ipcRenderer.invoke('check-dependencies'),

  // Eksik bağımlılıkları kur
  installMissingDependencies: () => ipcRenderer.invoke('install-missing-dependencies'),

  // Python script çalıştırma
  runPythonScript: (scriptPath, args) => ipcRenderer.invoke('run-python-script', scriptPath, args),

  // Git push task
  runGitPush: (params) => ipcRenderer.invoke('run-git-push', params),

  // Terraform komut çalıştırma
  runTerraform: (command, args) => ipcRenderer.invoke('run-terraform', command, args),

  // Dosya seçme dialog'u
  selectFile: (options) => ipcRenderer.invoke('select-file', options),

  // Healthcheck
  healthcheckStart: (ip, intervalSeconds = 10) => ipcRenderer.invoke('healthcheck-start', { ip, intervalSeconds }),
  healthcheckStop: () => ipcRenderer.invoke('healthcheck-stop'),

  // Terraform run
  terraformStart: (params) => ipcRenderer.invoke('terraform-start', params),
  terraformStop: () => ipcRenderer.invoke('terraform-stop'),
  terraformDestroy: (params) => ipcRenderer.invoke('terraform-destroy', params),

  // Pull/Deploy (Git -> CCE)
  pullStart: (params) => ipcRenderer.invoke('pull-start', params),
  pullStop: () => ipcRenderer.invoke('pull-stop'),

  // Eventler
  onProgress: (callback) => {
    ipcRenderer.on('progress', callback);
    return () => ipcRenderer.removeAllListeners('progress');
  },
  onError: (callback) => {
    ipcRenderer.on('error', callback);
    return () => ipcRenderer.removeAllListeners('error');
  },
  onLog: (callback) => {
    ipcRenderer.on('log', (_e, msg) => callback(msg));
    return () => ipcRenderer.removeAllListeners('log');
  },
  onHealthLog: (callback) => {
    ipcRenderer.on('health-log', (_e, msg) => callback(msg));
    return () => ipcRenderer.removeAllListeners('health-log');
  },
  onTerraformLog: (callback) => {
    ipcRenderer.on('terraform-log', (_e, msg) => callback(msg));
    return () => ipcRenderer.removeAllListeners('terraform-log');
  }
  ,
  onPullLog: (callback) => {
    ipcRenderer.on('pull-log', (_e, msg) => callback(msg));
    return () => ipcRenderer.removeAllListeners('pull-log');
  }
});

// Güvenlik için console.log'u devre dışı bırak (production'da)
if (process.env.NODE_ENV !== 'development') {
  console.log = () => {};
  console.warn = () => {};
  console.error = () => {};
} 