# =============================================================================
# TERRAFORM VARIABLES - GERÇEK DEĞERLER
# Kullanıcının subnet bilgilerine göre güncellenmiş
# =============================================================================

# Network Configuration
# Yeni VPC kullanılacak (create_vpc = true). Eski VPC ID'leri kaldırıldı.

# Optional Configuration
region        = "tr-central-201"
project_name  = "huawei-cce-project"
environment   = "production"

# Yeni VPC oluşturup onu kullanmak için:
create_vpc          = true
vpc_cidr            = "10.0.0.0/16"
cluster_subnet_cidr = "10.0.1.0/24"
eni_subnet_cidr     = "10.0.2.0/24"
availability_zone   = "tr-central-201a"
