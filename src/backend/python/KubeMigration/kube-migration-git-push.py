import os
import subprocess
import time

# GIT ve kubectl path manuel ekleniyor
os.environ["PATH"] += os.pathsep + r"C:\Program Files\Git\cmd"
os.environ["PATH"] += os.pathsep + r"C:\kubectl"

# Varsayılanlar (gerekirse korunur)
REPO_DIR        = os.getenv('REPO_DIR', './output')
REPO_REMOTE     = os.getenv('REPO_REMOTE', 'https://github.com/random-user/random-repo')

# KUBECONFIG yolunu env'den al; yoksa mevcut sabiti koru
_kubeconfig_path = os.getenv('KUBECONFIG')
if _kubeconfig_path:
    # Windows yolu için çift tırnak içinde ve ters bölü çizgileri korunur
    KUBECTL_CONTEXT = f"--kubeconfig=\"{_kubeconfig_path}\""
else:
    KUBECTL_CONTEXT = (
            f"--kubeconfig=\"D:\\random\\path\\to\\kubeconfig-example.yaml\""
    )

def safe_print(msg: str):
    try:
        print(msg)
    except UnicodeEncodeError:
        # Windows konsolda emoji/özel karakter sorunu için emojileri kaldır
        try:
            print(msg.encode('ascii', errors='ignore').decode('ascii'))
        except Exception:
            print('[log] (unicode)')

safe_print(f"[DEBUG] KUBECTL_CONTEXT: {KUBECTL_CONTEXT}")

def run(cmd: str) -> str:
    """Komutu çalıştır; hata olursa ekrana basıp yükselt."""
    try:
        return subprocess.check_output(cmd, shell=True, encoding="utf-8")
    except subprocess.CalledProcessError as e:
        print(f"❌ Komut hatası: {cmd}\n{e}")
        raise

def export_all_manifests():
    """Tüm namespace’lerdeki temel kaynakları YAML olarak dışa aktar."""
    os.makedirs(REPO_DIR, exist_ok=True)
    resources = ["pods", "deployments", "services", "configmaps", "persistentvolumeclaims"]
    namespaces = run(
        f"kubectl {KUBECTL_CONTEXT} get ns -o jsonpath='{{.items[*].metadata.name}}'"
    ).replace("'", "").split()

    for ns in namespaces:
        for res in resources:
            try:
                items = run(f"kubectl {KUBECTL_CONTEXT} get {res} -n {ns} -o name").splitlines()
                for item in items:
                    _, name = item.split("/")
                    yaml_output = run(f"kubectl {KUBECTL_CONTEXT} get {item} -n {ns} -o yaml")
                    folder = os.path.join(REPO_DIR, ns)
                    os.makedirs(folder, exist_ok=True)
                    path = os.path.join(folder, f"{res}-{name}.yaml")
                    with open(path, "w", encoding="utf-8") as f:
                        f.write(yaml_output)
                    print(f"✅ Export: {ns}/{res}-{name}.yaml")
            except subprocess.CalledProcessError:
                continue

def git_push_if_changed():
    """Export sonrası yereldeki değişiklikleri GitHub’a push et."""
    os.chdir(REPO_DIR)

    # 1) Eğer .git yoksa init et ve main dalını oluştur/kaynaştır
    if not os.path.isdir(".git"):
        print("⚠  Git repo bulunamadı, init ediliyor...")
        subprocess.run("git init", shell=True, check=True)
        subprocess.run("git checkout -b main", shell=True, check=True)
    else:
        # Mevcutsa main’e geç
        subprocess.run("git checkout main", shell=True, check=True)

    # 2) origin’u tekrar ekle (varsa hata yoksay)
    subprocess.run("git remote remove origin", shell=True, check=False)
    subprocess.run(f"git remote add origin {REPO_REMOTE}", shell=True, check=True)

    # 3) Uzakta main dalı var mı?
    has_main = (
        subprocess.run(
            "git ls-remote --heads origin main",
            shell=True, capture_output=True, text=True
        ).stdout.strip() != ""
    )

    if has_main:
        subprocess.run("git fetch origin", shell=True, check=True)
        try:
            subprocess.run("git reset --hard origin/main", shell=True, check=True)
        except subprocess.CalledProcessError:
            print("⚠ origin/main reset hatası, atlanıyor")
    else:
        print("⚠ origin/main bulunamadı, ilk push’da remote dalı oluşturulacak")

    # 4) Değişiklikleri sahnele
    subprocess.run("git add .", shell=True, check=True)

    # 5) HEAD var mı? (unborn HEAD kontrolü)
    head_exists = subprocess.run(
        "git rev-parse --verify HEAD",
        shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    ).returncode == 0

    # 6) İlk commit mi? Yoksa normal güncelleme mi?
    if not head_exists:
        # Henüz commit yoksa initial commit & push
        subprocess.run('git commit -m "💾 Initial auto-commit"', shell=True, check=True)
        subprocess.run("git push -u origin main", shell=True, check=True)
        print("🚀 GitHub initial push ✅")
    else:
        # Mevcut HEAD’e göre değişiklik var mı?
        if subprocess.run("git diff --cached --quiet", shell=True).returncode != 0:
            subprocess.run('git commit -m "💾 Auto update"', shell=True, check=True)
            subprocess.run("git push origin main", shell=True, check=True)
            print("🚀 GitHub push ✅")
        else:
            print("📭 Değişiklik yok, push yapılmadı.")

if __name__ == "__main__":
    run_once = os.getenv('RUN_ONCE')
    if run_once:
        safe_print("🕒 Tek seferlik çalıştırma (RUN_ONCE=1)")
        export_all_manifests()
        git_push_if_changed()
    else:
        while True:
            safe_print("🕒 Yeni döngü başladı...\n")
            export_all_manifests()
            git_push_if_changed()
            safe_print("🕒 5 dakika bekleniyor...\n")
            time.sleep(300)
