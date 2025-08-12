// Huawei Cloud DevOps - Renderer Script
class DevOpsUI {
    constructor() {
        this.initializeElements();
        this.bindEvents();
        this.checkDependencies();
        this.addLog('🚀 KubeDRT started');
        this.attachGlobalLogListener();
    }

    initializeElements() {
        // Dependency elements
        this.dependencyStatus = document.getElementById('dependency-status');
        this.checkDependenciesBtn = document.getElementById('check-dependencies');
        this.installDependenciesBtn = document.getElementById('install-dependencies');
        this.depsLog = document.getElementById('deps-log');

        // Configuration elements
        this.configForm = document.getElementById('config-form');
        this.primaryRegion = document.getElementById('primary-region');
        this.secondaryRegion = document.getElementById('secondary-region');
        this.githubRepo = document.getElementById('github-repo');
        this.huaweiAccessKey = document.getElementById('huawei-access-key');
        this.kubeconfigPath = document.getElementById('kubeconfig-path');
        this.browseKubeconfigBtn = document.getElementById('browse-kubeconfig');
        this.loadConfigBtn = document.getElementById('load-config');
        this.configLog = document.getElementById('config-log');

        // Progress elements kaldırıldı
    this.stopAutoPushBtn = document.getElementById('stop-auto-push');

    // Healthcheck elements
    this.healthIp = document.getElementById('health-ip');
    this.healthIntervalInput = document.getElementById('health-interval');
    this.healthStartBtn = document.getElementById('health-start');
    this.healthStopBtn = document.getElementById('health-stop');
    this.healthLog = document.getElementById('health-log');
    this.healthCount = document.getElementById('health-count');
    this.healthStatus = document.getElementById('health-status');

    // Credential inputs (moved before Healthcheck)
    this.credAccess = document.getElementById('cred-access');
    this.credSecret = document.getElementById('cred-secret');

    // Terraform elements
    this.tfStartBtn = document.getElementById('tf-start');
    this.tfStopBtn = document.getElementById('tf-stop');
    this.tfDestroyBtn = document.getElementById('tf-destroy');
    this.tfLog = document.getElementById('tf-log');

    // Pull/Deploy elements
    this.pullRepo = document.getElementById('pull-repo');
    this.pullKubeconfig = document.getElementById('pull-kubeconfig');
    this.pullBrowseBtn = document.getElementById('browse-pull-kubeconfig');
    this.pullStartBtn = document.getElementById('pull-start');
    this.pullStopBtn = document.getElementById('pull-stop');
    this.pullTimeoutCancelBtn = document.getElementById('pull-timeout-cancel');
    this.pullTimeoutBadge = document.getElementById('pull-timeout');
    this.pullLog = document.getElementById('pull-log');
    this.pullTimeoutTimer = null;
    this.pullRemaining = 0;

    // Failover countdown
    this.failoverCountdownBadge = document.getElementById('failover-countdown');
    this.failoverTimer = null;
    this.failoverRemaining = 0;
    this.failoverTriggered = false;

        // Global log kartı kaldırıldı
    }

    bindEvents() {
        // Dependency events
        this.checkDependenciesBtn?.addEventListener('click', () => this.checkDependencies());
        this.installDependenciesBtn?.addEventListener('click', () => this.installDependencies());

        // Configuration events
        this.configForm?.addEventListener('submit', (e) => this.handleConfigSubmit(e));
        this.browseKubeconfigBtn?.addEventListener('click', () => this.browseKubeconfig());
        this.loadConfigBtn?.addEventListener('click', () => this.loadConfiguration());
        
        // Git push aksiyonu (örnek: yapılandırma kaydından sonra tetiklenebilir)
        // İstersen ayrı bir buton da eklenebilir

        // Process events kaldırıldı
        this.stopAutoPushBtn?.addEventListener('click', () => this.stopAutoPush());

    // Global log kartı kaldırıldı

    // Healthcheck events
    this.healthStartBtn?.addEventListener('click', () => this.startHealthcheck());
    this.healthStopBtn?.addEventListener('click', () => this.stopHealthcheck());

    // Terraform events
    this.tfStartBtn?.addEventListener('click', () => this.startTerraform(true));
    this.tfStopBtn?.addEventListener('click', () => this.stopTerraform());
    this.tfDestroyBtn?.addEventListener('click', () => this.destroyTerraform());

    // Pull events
    this.pullBrowseBtn?.addEventListener('click', () => this.browsePullKubeconfig());
    this.pullStartBtn?.addEventListener('click', () => this.manualStartPull());
    this.pullStopBtn?.addEventListener('click', () => this.stopPull());
    this.pullTimeoutCancelBtn?.addEventListener('click', () => this.clearPullTimeoutCountdown());
    }

  attachGlobalLogListener() {
    // Ana süreçten gelen tüm 'log' eventlerini sürekli dinle
    if (this.detachGlobalLog) {
      this.detachGlobalLog();
    }
    this.detachGlobalLog = window.electronAPI.onLog((msg) => this.addLog(String(msg)));
    if (this.detachHealthLog) {
      this.detachHealthLog();
    }
    this.detachHealthLog = window.electronAPI.onHealthLog((msg) => this.addHealthLog(String(msg)));
    if (this.detachTfLog) {
      this.detachTfLog();
    }
    this.detachTfLog = window.electronAPI.onTerraformLog((msg) => this.addTfLog(String(msg)));
    if (this.detachPullLog) {
      this.detachPullLog();
    }
    this.detachPullLog = window.electronAPI.onPullLog((msg) => this.addPullLog(String(msg)));
  }

  beginDepsLogCapture() {
    // Global log dinleyicisini geçici olarak kaldır ve deps-log'a yönlendir
    if (this._depsCapturing) return;
    this._depsCapturing = true;
    if (this.detachGlobalLog) {
      this.detachGlobalLog();
      this.detachGlobalLog = null;
    }
    if (this.detachDepsLogListener) {
      this.detachDepsLogListener();
      this.detachDepsLogListener = null;
    }
    this.detachDepsLogListener = window.electronAPI.onLog((msg) => this.addDepsLog(String(msg)));
  }

  endDepsLogCapture() {
    if (!this._depsCapturing) return;
    this._depsCapturing = false;
    if (this.detachDepsLogListener) {
      this.detachDepsLogListener();
      this.detachDepsLogListener = null;
    }
    // Global log dinleyicisini tekrar kur
    if (!this.detachGlobalLog) {
      this.detachGlobalLog = window.electronAPI.onLog((msg) => this.addLog(String(msg)));
    }
  }

    async checkDependencies() {
        this.addDepsLog('🔍 Checking system requirements...');
        this.beginDepsLogCapture();
        this.checkDependenciesBtn.disabled = true;
        this.checkDependenciesBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Checking...';

        try {
            const dependencies = await window.electronAPI.checkDependencies();
            this.updateDependencyStatus(dependencies);
            this.addDepsLog('✅ System requirements check completed');
        } catch (error) {
            this.addDepsLog(`❌ Error: ${error.message}`, 'error');
        } finally {
            this.checkDependenciesBtn.disabled = false;
            this.checkDependenciesBtn.innerHTML = '<i class="fas fa-sync-alt me-2"></i>Check Requirements';
            this.endDepsLogCapture();
        }
    }

    updateDependencyStatus(dependencies) {
        this.dependencyStatus.innerHTML = '';
        
        Object.entries(dependencies).forEach(([name, status]) => {
            const col = document.createElement('div');
            col.className = 'col-6 col-lg-3 mb-3';
            
            const card = document.createElement('div');
            card.className = 'dependency-card h-100';
            
            if (status.installed) {
                card.classList.add('success');
            } else {
                card.classList.add('error');
            }

            const icon = status.installed ? 'fas fa-check-circle text-success' : 'fas fa-times-circle text-danger';
            const statusText = status.installed ? 'Kurulu' : 'Kurulu Değil';
            const versionDisplay = status.version ? status.version : '';

            card.innerHTML = `
                <div class="mb-3">
                    <i class="${icon} fa-2x"></i>
                </div>
                <div class="fw-bold text-dark mb-2">${name.toUpperCase()}</div>
                <div class="fw-medium ${status.installed ? 'text-success' : 'text-danger'} mb-2">${statusText}</div>
                ${versionDisplay ? `<div class="badge bg-light text-dark">${versionDisplay}</div>` : ''}
            `;

            col.appendChild(card);
            this.dependencyStatus.appendChild(col);
        });
    }

    async installDependencies() {
        this.addDepsLog('📦 Missing dependencies will be installed...', 'info');
        this.beginDepsLogCapture();
        this.installDependenciesBtn.disabled = true;
        this.installDependenciesBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Installing...';

        try {
            const result = await window.electronAPI.installMissingDependencies();
            if (result.success && !result.alreadyOk) {
                this.addDepsLog('🔁 Verifying after installation...');
                await this.checkDependencies();
            } else if (result.alreadyOk) {
                this.addDepsLog('✅ No missing dependencies.');
            } else {
                this.addDepsLog('❌ An issue occurred during installation', 'error');
            }
        } catch (error) {
            this.addDepsLog(`❌ Installation error: ${error.message}`, 'error');
        } finally {
            this.installDependenciesBtn.disabled = false;
            this.installDependenciesBtn.innerHTML = '<i class="fas fa-download me-2"></i>Auto Install';
            this.endDepsLogCapture();
        }
    }

    async handleConfigSubmit(e) {
        e.preventDefault();
        this.addConfigLog('💾 Saving configuration...');

        const config = {
            githubRepo: this.githubRepo.value,
            kubeconfigPath: this.kubeconfigPath.value
        };

        if (!config.githubRepo) {
            this.addConfigLog('❌ GitHub repository is required', 'error');
            return;
        }
        if (!config.kubeconfigPath) {
            this.addConfigLog('❌ Kubeconfig path is required', 'error');
            return;
        }

        await this.delay(300);
        this.addConfigLog('✅ Configuration saved');

        // Pull/Deploy bölümündeki repo alanını otomatik doldur
        if (this.pullRepo && config.githubRepo) {
            this.pullRepo.value = config.githubRepo;
            this.addPullLog(`GitHub repo synced: ${config.githubRepo}`);
        }

        // İlk push hemen
        await this.runGitPushOnce(config);

        // 5 dakikada bir tekrar (toggle edilebilir flag ile)
        this.stopAutoPush();
        this.addConfigLog('⏱️ Auto push every 5 minutes enabled');
        this.autoPushInterval = setInterval(() => {
            this.runGitPushOnce(config);
        }, 5 * 60 * 1000);

    }

    stopAutoPush() {
        if (this.autoPushInterval) {
            clearInterval(this.autoPushInterval);
            this.autoPushInterval = null;
            this.addConfigLog('⏹️ Auto push stopped');
        }
    }

    async runGitPushOnce(config) {
        // Sistem loglarını eşzamanlı olarak yapılandırma paneline de aynala
        let detachMirror;
        try {
            detachMirror = window.electronAPI.onLog((msg) => this.addConfigLog(String(msg)));
            this.addConfigLog('📤 Pushing YAMLs to GitHub...');
            const res = await window.electronAPI.runGitPush({
                githubRepoUrl: config.githubRepo,
                kubeconfigPath: config.kubeconfigPath
            });
            if (res.success) {
                this.addConfigLog('✅ Git push completed');
                if (res.stdout) this.addConfigLog(res.stdout);
            } else {
                this.addConfigLog(`❌ Git push error: ${res.error || 'unknown error'}`, 'error');
                if (res.stderr) this.addConfigLog(res.stderr, 'error');
                if (res.stdout) this.addConfigLog(res.stdout);
            }
        } catch (err) {
            this.addConfigLog(`❌ Git push exception: ${err.message}`, 'error');
        } finally {
            if (typeof detachMirror === 'function') detachMirror();
        }
    }

    async browseKubeconfig() {
        try {
            const result = await window.electronAPI.selectFile({
                title: 'Select Kubeconfig File',
                filters: [
                    { name: 'YAML Files', extensions: ['yaml', 'yml'] },
                    { name: 'All Files', extensions: ['*'] }
                ]
            });
            
            if (!result.canceled && result.filePaths.length > 0) {
                this.kubeconfigPath.value = result.filePaths[0];
                this.addConfigLog(`📁 Kubeconfig selected: ${result.filePaths[0]}`);
            }
        } catch (error) {
            this.addConfigLog(`❌ File selection error: ${error.message}`, 'error');
        }
    }

    async loadConfiguration() {
        this.addLog('📂 Loading configuration...');
        
        try {
            const result = await window.electronAPI.selectFile({
                title: 'Select Configuration File',
                filters: [
                    { name: 'JSON Files', extensions: ['json'] },
                    { name: 'All Files', extensions: ['*'] }
                ]
            });
            
            if (!result.canceled && result.filePaths.length > 0) {
                // Simulate loading configuration
                await this.delay(1000);
                this.addLog(`✅ Configuration loaded: ${result.filePaths[0]}`);
                
                // Enable start process button
                this.startProcessBtn.disabled = false;
            }
        } catch (error) {
            this.addLog(`❌ Configuration load error: ${error.message}`, 'error');
        }
    }

    async startProcess() {
        this.addLog('🚀 Starting process...');
        this.startProcessBtn.disabled = true;
        this.stopProcessBtn.disabled = false;
        this.currentStep.innerHTML = '<i class="fas fa-play me-2"></i>İşlem başlatıldı...';

        const steps = [
            { name: 'YAML dosyaları GitHub\'dan çekiliyor...', progress: 20 },
            { name: 'Birincil bölge sağlık kontrolü yapılıyor...', progress: 40 },
            { name: 'İkincil bölgede CCE oluşturuluyor...', progress: 60 },
            { name: 'Node\'lar ve Cluster yapılandırılıyor...', progress: 80 },
            { name: 'YAML dosyaları yeni bölgeye uygulanıyor...', progress: 100 }
        ];

        for (let i = 0; i < steps.length; i++) {
            const step = steps[i];
            this.addLog(`🔄 ${step.name}`);
            this.updateProgress(step.progress, step.name);
            await this.delay(2000);
        }

        this.addLog('✅ Huawei Cloud DevOps işlemi başarıyla tamamlandı!');
        this.currentStep.innerHTML = '<i class="fas fa-check-circle me-2"></i>İşlem tamamlandı. Sistem hazır.';
        this.startProcessBtn.disabled = false;
        this.stopProcessBtn.disabled = true;
    }

    stopProcess() {
        this.addLog('⏹️ Process stopped');
        this.startProcessBtn.disabled = false;
        this.stopProcessBtn.disabled = true;
        this.currentStep.innerHTML = '<i class="fas fa-stop me-2"></i>Process stopped';
    }

    updateProgress(percentage, stepName) {
        this.progressBar.style.width = `${percentage}%`;
        this.progressPercentage.textContent = `${percentage}%`;
        this.currentStep.innerHTML = `<i class="fas fa-cog fa-spin me-2"></i>${stepName}`;
    }

    addLog(message, type = 'info') {
        try {
            const timestamp = new Date().toLocaleTimeString();
            const logEntry = document.createElement('div');
            logEntry.className = `log-entry ${type === 'error' ? 'text-danger' : 'text-light'}`;
            logEntry.textContent = `[${timestamp}] ${message}`;
            if (this.logOutput) {
                this.logOutput.appendChild(logEntry);
                this.logOutput.scrollTop = this.logOutput.scrollHeight;
            } else {
                // Global log kartı kaldırıldıysa sessizce konsola yaz
                console[type === 'error' ? 'error' : 'log'](logEntry.textContent);
            }
        } catch (_) {
            // Güvenlik: hiçbir durumda renderer çökmesin
        }
    }

    addDepsLog(message, type = 'info') {
        const ts = new Date().toLocaleTimeString();
        const entry = document.createElement('div');
        entry.className = `${type === 'error' ? 'text-danger' : 'text-light'}`;
        entry.textContent = `[${ts}] ${message}`;
        if (this.depsLog) {
            this.depsLog.appendChild(entry);
            this.depsLog.scrollTop = this.depsLog.scrollHeight;
        } else {
            // Güvenlik: viewport oluşmadıysa genel loga düşür
            this.addLog(message, type);
        }
    }

    addConfigLog(message, type = 'info') {
        const ts = new Date().toLocaleTimeString();
        const entry = document.createElement('div');
        entry.className = `${type === 'error' ? 'text-danger' : 'text-light'}`;
        entry.textContent = `[${ts}] ${message}`;
        this.configLog.appendChild(entry);
        this.configLog.scrollTop = this.configLog.scrollHeight;
    }

    clearLogs() {
        if (this.logOutput) {
            this.logOutput.innerHTML = '';
            this.addLog('🧹 Loglar temizlendi');
        }
    }

  addHealthLog(message) {
    const ts = new Date().toLocaleTimeString();
    const entry = document.createElement('div');
    entry.textContent = `[${ts}] ${message}`;
    this.healthLog.appendChild(entry);
    this.healthLog.scrollTop = this.healthLog.scrollHeight;
    const current = parseInt(this.healthCount.textContent || '0', 10) || 0;
    this.healthCount.textContent = String(current + 1);
    this.healthStatus.textContent = message;

    // DOWN olayını yakala -> geri sayımı başlat
    if (/\bDOWN\b/i.test(message)) {
      // Zaten tetiklendiyse veya sayım aktifse tekrar başlatma
      if (!this.failoverTimer && !this.failoverTriggered) this.startFailoverCountdown();
    }
    // UP olursa geri sayımı iptal
    if (/\bUP\b/i.test(message)) {
      this.cancelFailoverCountdown('Servis tekrar UP oldu; otomatik başlatma iptal edildi');
    }
  }

  async startHealthcheck() {
    const ip = (this.healthIp?.value || '').trim();
    const iv = parseInt(this.healthIntervalInput?.value || '10', 10) || 10;
        if (!ip) {
      this.addHealthLog('IP/Host is required');
      return;
    }
    this.healthCount.textContent = '0';
    this.healthStatus.textContent = 'Starting...';
    const res = await window.electronAPI.healthcheckStart(ip, iv);
    if (!res.success) {
      this.addHealthLog(`Start error: ${res.error}`);
    } else {
      this.addHealthLog(`Healthcheck started (${ip}, ${iv}s)`);
    }
  }

  async stopHealthcheck() {
    const res = await window.electronAPI.healthcheckStop();
    if (!res.success) {
      this.addHealthLog(`Stop error: ${res.error}`);
    } else {
      this.addHealthLog('Healthcheck stopped');
      this.clearFailoverCountdown();
      this.failoverTriggered = false;
    }
  }

  addTfLog(message) {
    const ts = new Date().toLocaleTimeString();
    const entry = document.createElement('div');
    entry.textContent = `[${ts}] ${message}`;
    this.tfLog.appendChild(entry);
    this.tfLog.scrollTop = this.tfLog.scrollHeight;
  }

  async startTerraform(manual = false) {
    const envName = 'envs/ankara';
    const accessKey = (this.credAccess?.value || '').trim();
    const secretKey = (this.credSecret?.value || '').trim();
    if (!accessKey || !secretKey) {
      this.addTfLog('Access/Secret Key required');
      return;
    }
    this.addTfLog(manual ? 'Starting Terraform...' : 'Auto failover: Starting Terraform...');
    const res = await window.electronAPI.terraformStart({ envName, accessKey, secretKey });
    if (!res.success) {
      this.addTfLog(`Error: ${res.error || 'unknown'}`);
    } else {
      this.addTfLog('Terraform completed successfully');
      // Terraform sonrası kubeconfig yolunu otomatik doldur
      if (res.kubeconfigPath) {
        this.lastTerraformKubeconfigPath = res.kubeconfigPath;
        if (this.pullKubeconfig) this.pullKubeconfig.value = res.kubeconfigPath;
        this.addPullLog(`kubeconfig path auto-filled: ${res.kubeconfigPath}`);
      }
      // Terraform başarıyla bittiğinde 2 dakikalık geri sayımı başlat (otomatik Pull)
      this.startPullTimeoutCountdown();
    }
    // Manuel başlatma veya otomatik tetiklemede geri sayımı iptal et
    this.clearFailoverCountdown();
    this.failoverTriggered = true; // Tek sefer tetikleme
  }

  // Pull/Deploy helpers
  addPullLog(message) {
    const ts = new Date().toLocaleTimeString();
    const entry = document.createElement('div');
    entry.textContent = `[${ts}] ${message}`;
    this.pullLog.appendChild(entry);
    this.pullLog.scrollTop = this.pullLog.scrollHeight;
  }

  async browsePullKubeconfig() {
    try {
      const result = await window.electronAPI.selectFile({
        title: 'Kubeconfig (Ankara) Seç',
        filters: [
          { name: 'YAML Files', extensions: ['yaml', 'yml'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      });
      if (!result.canceled && result.filePaths.length > 0) {
        this.pullKubeconfig.value = result.filePaths[0];
        this.addPullLog(`📁 Kubeconfig seçildi: ${result.filePaths[0]}`);
      }
    } catch (e) {
      this.addPullLog(`❌ Dosya seçimi hatası: ${e.message}`);
    }
  }

  startPullTimeoutCountdown() {
    // Zaten varsa sıfırla
    this.clearPullTimeoutCountdown(false);
    this.pullRemaining = 120; // 2 dakika
    this.updatePullTimeoutBadge();
    this.pullTimeoutBadge?.classList.remove('d-none');
    this.pullTimeoutTimer = setInterval(() => {
      this.pullRemaining -= 1;
      this.updatePullTimeoutBadge();
      if (this.pullRemaining <= 0) {
        this.addPullLog('Otomatik Pull/Deploy tetikleniyor...');
        this.clearPullTimeoutCountdown();
        this.startPull();
      }
    }, 1000);
  }

  updatePullTimeoutBadge() {
    if (this.pullTimeoutBadge) {
      this.pullTimeoutBadge.textContent = `Otomatik başlatma: ${this.pullRemaining}s`;
    }
  }

  clearPullTimeoutCountdown(hide = true) {
    if (this.pullTimeoutTimer) {
      clearInterval(this.pullTimeoutTimer);
      this.pullTimeoutTimer = null;
    }
    if (hide) this.pullTimeoutBadge?.classList.add('d-none');
  }

  async manualStartPull() {
    this.clearPullTimeoutCountdown();
    await this.startPull();
  }

  async startPull() {
    // Otomatik fallbacks: repo -> config formu; kubeconfig -> Terraform çıktısı
    const githubRepoUrl = ((this.pullRepo?.value || this.githubRepo?.value) || '').trim();
    const kubeconfigPath = ((this.pullKubeconfig?.value || this.lastTerraformKubeconfigPath) || '').trim();
    if (!githubRepoUrl) {
      this.addPullLog('GitHub repository not provided (config/pull input empty)');
      return;
    }
    if (!kubeconfigPath) {
      this.addPullLog('Ankara kubeconfig path not provided (Terraform result/pull input empty)');
      return;
    }
    this.addPullLog('Starting Pull/Deploy...');
    const res = await window.electronAPI.pullStart({ githubRepoUrl, kubeconfigPath });
    if (!res.success) {
      this.addPullLog(`Start error: ${res.error || 'unknown'}`);
    }
  }

  async stopPull() {
    const res = await window.electronAPI.pullStop();
    if (!res.success) {
      this.addPullLog(`Stop error: ${res.error || 'unknown'}`);
    } else {
      this.addPullLog('Pull/Deploy stopped');
    }
  }

  // browseTerraformEnv kaldırıldı

  async stopTerraform() {
    const res = await window.electronAPI.terraformStop();
    if (!res.success) {
      this.addTfLog(`Stop error: ${res.error || 'unknown'}`);
    } else {
      this.addTfLog('Terraform stopped');
    }
  }

  async destroyTerraform() {
    const accessKey = (this.credAccess?.value || '').trim();
    const secretKey = (this.credSecret?.value || '').trim();
    if (!accessKey || !secretKey) {
      this.addTfLog('Access/Secret Key required');
      return;
    }
    this.addTfLog('Starting terraform destroy...');
    const res = await window.electronAPI.terraformDestroy({ accessKey, secretKey });
    if (!res.success) {
      this.addTfLog(`Destroy error: ${res.error || 'unknown'}`);
    } else {
      this.addTfLog('Destroy completed');
    }
  }

  startFailoverCountdown() {
    // Zaten bir geri sayım varsa yenile
    this.clearFailoverCountdown(false);
    this.failoverRemaining = 60;
    this.updateCountdownBadge();
    this.failoverCountdownBadge?.classList.remove('d-none');
    this.failoverTimer = setInterval(() => {
      this.failoverRemaining -= 1;
      this.updateCountdownBadge();
      if (this.failoverRemaining <= 0) {
        this.addHealthLog('Auto failover starting...');
        this.clearFailoverCountdown();
        this.failoverTriggered = true;
        // Otomatik başlat
        this.startTerraform(false);
      }
    }, 1000);
  }

  updateCountdownBadge() {
    if (this.failoverCountdownBadge) {
      this.failoverCountdownBadge.textContent = `Auto provision in: ${this.failoverRemaining}s`;
    }
  }

  clearFailoverCountdown(hide = true) {
    if (this.failoverTimer) {
      clearInterval(this.failoverTimer);
      this.failoverTimer = null;
    }
    if (hide) this.failoverCountdownBadge?.classList.add('d-none');
  }

  cancelFailoverCountdown(reasonText) {
    if (this.failoverTimer) {
      this.clearFailoverCountdown();
      if (reasonText) this.addHealthLog(reasonText);
    }
    // UP olduğunda tekrar tetiklenebilmesini istiyorsak flag'i sıfırla
    if (/\bUP\b/i.test(String(reasonText || ''))) {
      this.failoverTriggered = false;
    }
  }

    async exportLogs() {
        this.addLog('📤 Exporting logs...');
        
        try {
            const logContent = this.logOutput.textContent;
            const result = await window.electronAPI.selectFile({
                title: 'Save Log File',
                filters: [
                    { name: 'Text Files', extensions: ['txt'] },
                    { name: 'All Files', extensions: ['*'] }
                ],
                properties: ['saveFile']
            });
            
            if (!result.canceled && result.filePaths.length > 0) {
                // Simulate saving logs
                await this.delay(1000);
                this.addLog(`✅ Logs exported: ${result.filePaths[0]}`);
            }
        } catch (error) {
            this.addLog(`❌ Log export error: ${error.message}`, 'error');
        }
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new DevOpsUI();
}); 