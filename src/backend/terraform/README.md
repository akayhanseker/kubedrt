# 🚀 Huawei Cloud CCE Kubernetes Cluster

Bu Terraform projesi, **Huawei Cloud'da production-ready Kubernetes altyapısı** kurmak için tasarlanmıştır.

## 📋 **Özellikler**

### ✅ **CCE Cluster**
- **3 Master Node** - High Availability (HA) modda
- **3 Availability Zone** - tr-west-1a, tr-west-1b, tr-west-1a
- **Kubernetes v1.30** - Güncel sürüm
- **ENI Network** - Turbo cluster için optimize edilmiş
- **RBAC Authentication** - Güvenli erişim kontrolü
- **NAT Gateway** - Node'lar için otomatik internet erişimi

### ✅ **Node Pools**
- **2 Adet Node Pool** - Proje bazlı ayırım
- **Kubernetes Labels** - Pod scheduling için
- **Cloud Tags** - Kaynak yönetimi için
- **Otomatik Scaling** - İhtiyaca göre ölçeklendirme

## 🏗️ **Proje Yapısı**

```
huawei/
├── main.tf                    # Ana orchestration dosyası
├── variables.tf               # Input parametreleri
├── outputs.tf                 # Deployment çıktıları
├── provider.tf                # Huawei Cloud provider config
├── terraform.tfvars           # Değişken değerleri
├── README.md                  # 📖 Bu dosya
├── cce_cluster/               # CCE Cluster modülü
│   ├── main.tf
│   ├── variables.tf
│   └── outputs.tf
└── node_pool/                 # Node Pool modülü
    ├── main.tf
    ├── variables.tf
    └── outputs.tf
```

## 🚀 **Hızlı Başlangıç**

### **1. Ön Gereksinimler**
```bash
# Terraform yükleyin (>= 1.0)
terraform --version

# Huawei Cloud CLI yükleyin
pip install huaweicloudcli

# Kimlik doğrulama bilgilerini ayarlayın
export HW_ACCESS_KEY="your-access-key"
export HW_SECRET_KEY="your-secret-key"
```

### **2. Projeyi Klonlayın**
```bash
git clone <repository-url>
cd huawei-cce-project
```

### **3. Değişkenleri Yapılandırın**
```bash
# Örnek dosyayı kopyalayın
cp terraform.tfvars.example terraform.tfvars

# Değişkenleri düzenleyin
nano terraform.tfvars
```

### **4. Deploy Edin**
```bash
# Terraform'u başlatın
terraform init

# Planlama yapın
terraform plan

# Deploy edin
terraform apply
```

### **5. Kubectl'i Yapılandırın**
```bash
# Config komutunu alın
terraform output kubectl_config

# Komuti çalıştırın
huaweicloud cce cluster describe <cluster-id> --region tr-west-1
```

## ⚙️ **Konfigürasyon**

### **Gerekli Parametreler**
| Parametre | Açıklama | Örnek |
|-----------|----------|--------|
| `vpc_id` | VPC ID | `vpc-xxxxxxxx` |
| `subnet_id` | Subnet ID | `subnet-xxxxxxxx` |
| `eni_subnet_ids` | ENI Subnet ID'leri | `["subnet-1", "subnet-2"]` |

### **Opsiyonel Parametreler**
| Parametre | Varsayılan | Açıklama |
|-----------|------------|----------|
| `region` | `tr-west-1` | Huawei Cloud bölgesi |
| `project_name` | `huawei-cce-project` | Proje adı |
| `environment` | `production` | Ortam adı |
| `service_cidr_block` | `10.247.0.0/16` | Kubernetes services CIDR |

## 🎯 **Pod Scheduling Örnekleri**

### **Project A Pod'ları**
```yaml
apiVersion: v1
kind: Pod
metadata:
  name: project-a-app
spec:
  nodeSelector:
    project: "project-a"
    environment: "production"
  containers:
    - name: app
      image: nginx
```

### **Project B Pod'ları**
```yaml
apiVersion: v1
kind: Pod
metadata:
  name: project-b-app
spec:  
  nodeSelector:
    project: "project-b"
    environment: "production"
  containers:
    - name: app
      image: nginx
```

## 📊 **Deployment Çıktıları**

| Output | Açıklama |
|--------|----------|
| `cluster_id` | CCE Cluster ID |
| `cluster_endpoint` | Kubernetes API endpoint |
| `node_pool_project_a_id` | Project A node pool ID |
| `node_pool_project_b_id` | Project B node pool ID |
| `nat_gateway_id` | NAT Gateway ID |
| `nat_eip_address` | NAT Gateway public IP adresi |
| `kubectl_config` | Kubectl konfigürasyon komutu |

## 🔧 **Troubleshooting**

### **Sık Karşılaşılan Sorunlar**

1. **VPC bulunamıyor:**
   ```bash
   # VPC ID'yi kontrol edin
   huaweicloud vpc list
   ```

2. **Subnet erişim sorunu:**
   ```bash
   # Subnet'in VPC'de olduğunu doğrulayın
   huaweicloud vpc subnet list --vpc-id <vpc-id>
   ```

3. **Authentication hatası:**
   ```bash
   # Kimlik bilgilerini kontrol edin
   echo $HW_ACCESS_KEY
   echo $HW_SECRET_KEY
   ```