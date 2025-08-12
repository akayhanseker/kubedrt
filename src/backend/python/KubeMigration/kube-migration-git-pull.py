import os
import yaml
import subprocess
import shutil
import stat

# ======= PATH ve ENV AYARLARI =======
# Git ve kubectl için olası kurulum yollarını PATH'e ekle
os.environ["PATH"] += os.pathsep + r"C:\\Program Files\\Git\\cmd"
os.environ["PATH"] += os.pathsep + r"C:\\kubectl"

# ENV'den değerleri al (UI bu env'leri geçiriyor)
GIT_REPO_URL = os.getenv('REPO_REMOTE', "https://github.com/random-user/random-repo")
CLONE_DIR = os.getenv('REPO_DIR', "./restore_output")
_kubeconfig_path = os.getenv('KUBECONFIG')

# KUBECTL bağlamını hazırla
if _kubeconfig_path:
    KUBECTL_CONTEXT = f"--kubeconfig=\"{_kubeconfig_path}\""
else:
    # Fallback (geliştirme için)
    KUBECTL_CONTEXT = (
        f"--kubeconfig=\"C:\\kube-migration\\kubeconfig.yaml\""
    )

def safe_print(msg: str):
    try:
        print(msg)
    except UnicodeEncodeError:
        try:
            print(msg.encode('ascii', errors='ignore').decode('ascii'))
        except Exception:
            print('[log] (unicode)')

# ======= YARDIMCI =======
def remove_readonly(func, path, _):
    os.chmod(path, stat.S_IWRITE)
    func(path)

# ======= 1. Eski restore klasörünü sil =======
def clean_old_restore():
    if os.path.exists(CLONE_DIR):
        print("♻ Eski restore klasörü siliniyor...")
        shutil.rmtree(CLONE_DIR, onerror=remove_readonly)

# ======= 2. Git repo klonla =======
def clone_git_repo():
    print("📥 GitHub repo klonlanıyor...")
    # CLONE_DIR bir klasör adı ise üst dizin "." olabilir
    parent = os.path.dirname(CLONE_DIR) or "."
    os.makedirs(parent, exist_ok=True)
    # Eğer klasör mevcutsa temizle
    if os.path.exists(CLONE_DIR):
        shutil.rmtree(CLONE_DIR, onerror=remove_readonly)
    subprocess.run(["git", "clone", GIT_REPO_URL, CLONE_DIR], check=True)

# ======= 3. Namespace listesini al =======
def get_existing_namespaces():
    try:
        result = subprocess.run(
            f"kubectl {KUBECTL_CONTEXT} get ns -o json",
            shell=True,
            capture_output=True, text=True, check=True
        )
        data = yaml.safe_load(result.stdout)
        return [item["metadata"]["name"] for item in data.get("items", [])]
    except subprocess.CalledProcessError as e:
        print("❌ Namespace listesi alınamadı:", e.stderr)
        return []

# ======= 4. Namespace yoksa oluştur =======
def create_namespace_if_missing(ns, existing_namespaces):
    if ns not in existing_namespaces:
        print(f"➕ Namespace oluşturuluyor: {ns}")
        try:
            subprocess.run(
                f"kubectl {KUBECTL_CONTEXT} create namespace {ns}",
                shell=True, check=True, capture_output=True
            )
            existing_namespaces.append(ns)  # ✅ Listeye ekle ki tekrar oluşturulmasın
        except subprocess.CalledProcessError as e:
            if "AlreadyExists" in e.stderr.decode():
                print(f"⚠ Namespace zaten var (geçildi): {ns}")
            else:
                print(f"❌ Namespace oluşturulamadı: {ns} -> {e.stderr.decode()}")

    else:
        print(f"✅ Namespace zaten var: {ns}")

# ======= 5. Namespace'leri oluştur =======
def fix_and_prepare_namespaces():
    print("🔍 Namespace kontrol ediliyor...")
    existing_namespaces = get_existing_namespaces()

    for root, _, files in os.walk(CLONE_DIR):
        for file in files:
            if file.endswith(".yaml") or file.endswith(".yml"):
                path = os.path.join(root, file)
                with open(path, "r", encoding="utf-8") as f:
                    try:
                        docs = list(yaml.safe_load_all(f))
                    except Exception:
                        print(f"⚠ YAML hatalı atlandı: {path}")
                        continue

                for doc in docs:
                    if isinstance(doc, dict) and "metadata" in doc:
                        ns = doc["metadata"].get("namespace")
                        if ns:
                            create_namespace_if_missing(ns, existing_namespaces)

# ======= 6. YAML'ları apply et =======
def apply_all_yamls():
    print("🚀 YAML dosyaları Ankara CCE cluster'ına uygulanıyor...")
    force_replace = os.getenv('PULL_FORCE_REPLACE', '0') == '1'
    for root, _, files in os.walk(CLONE_DIR):
        for file in files:
            if file.endswith(".yaml") or file.endswith(".yml"):
                path = os.path.join(root, file)
                try:
                    # Normal apply denemesi
                    subprocess.run(
                        f"kubectl {KUBECTL_CONTEXT} apply -f \"{path}\"",
                        shell=True, check=True, capture_output=True
                    )
                    print(f"✅ Uygulandı: {path}")
                except subprocess.CalledProcessError as e:
                    err = (e.stderr or b'').decode(errors='ignore')
                    # Çakışma/last-applied sorunlarında server-side apply ile zorla
                    if 'Conflict' in err or 'has been modified' in err:
                        try:
                            subprocess.run(
                                f"kubectl {KUBECTL_CONTEXT} apply --server-side --force-conflicts -f \"{path}\"",
                                shell=True, check=True, capture_output=True
                            )
                            print(f"✅ Server-side apply ile uygulandı: {path}")
                            continue
                        except subprocess.CalledProcessError as e2:
                            err2 = (e2.stderr or b'').decode(errors='ignore')
                            if force_replace:
                                try:
                                    subprocess.run(
                                        f"kubectl {KUBECTL_CONTEXT} replace --force -f \"{path}\"",
                                        shell=True, check=True, capture_output=True
                                    )
                                    print(f"✅ Force replace ile uygulandı: {path}")
                                    continue
                                except subprocess.CalledProcessError as e3:
                                    print(f"⚠ Hata (force replace başarısız): {path} -> {(e3.stderr or b'').decode(errors='ignore')}")
                            print(f"⚠ Hata (server-side apply başarısız): {path} -> {err2}")
                            continue
                    # Diğer hatalar
                    print(f"⚠ Hata: {path} -> {err}")

# ======= MAIN =======
if __name__ == "__main__":
    safe_print("🎯 Ankara CCE'ye restore işlemi başlıyor...\n")
    safe_print(f"[DEBUG] REPO: {GIT_REPO_URL}")
    safe_print(f"[DEBUG] CLONE_DIR: {CLONE_DIR}")
    safe_print(f"[DEBUG] KUBECTL_CONTEXT: {KUBECTL_CONTEXT}")
    clean_old_restore()
    clone_git_repo()
    fix_and_prepare_namespaces()
    apply_all_yamls()
    safe_print("\n✅ Tüm işlemler başarıyla tamamlandı.")