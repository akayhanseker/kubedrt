# =============================================================================
# HUAWEI CLOUD CCE CLUSTER + NODE POOLS + NAT GATEWAY + ELB
# =============================================================================

# Optional: Create VPC and Subnets when requested
resource "huaweicloud_vpc" "this" {
  count = var.create_vpc ? 1 : 0

  name = "${var.project_name}-vpc"
  cidr = var.vpc_cidr

  tags = {
    Project     = var.project_name
    Environment = var.environment
    Purpose     = "VPC"
    ManagedBy   = "Terraform"
  }
}

resource "huaweicloud_vpc_subnet" "cluster" {
  count = var.create_vpc ? 1 : 0

  name              = "${var.project_name}-cluster-subnet"
  vpc_id            = huaweicloud_vpc.this[0].id
  cidr              = var.cluster_subnet_cidr
  availability_zone = var.availability_zone
  gateway_ip        = cidrhost(var.cluster_subnet_cidr, 1)

  tags = {
    Project     = var.project_name
    Environment = var.environment
    Purpose     = "Cluster-Subnet"
    ManagedBy   = "Terraform"
  }
}

resource "huaweicloud_vpc_subnet" "eni" {
  count = var.create_vpc ? 1 : 0

  name              = "${var.project_name}-eni-subnet"
  vpc_id            = huaweicloud_vpc.this[0].id
  cidr              = var.eni_subnet_cidr
  availability_zone = var.availability_zone
  gateway_ip        = cidrhost(var.eni_subnet_cidr, 1)

  tags = {
    Project     = var.project_name
    Environment = var.environment
    Purpose     = "ENI-Subnet"
    ManagedBy   = "Terraform"
  }
}

locals {
  effective_vpc_id         = var.create_vpc ? huaweicloud_vpc.this[0].id : var.vpc_id
  effective_subnet_id      = var.create_vpc ? huaweicloud_vpc_subnet.cluster[0].id : var.subnet_id
  # CCE ENI ağı için güvenli varsayılan: ENI subnet olarak cluster subnet'i kullan
  effective_eni_subnet_id = var.create_vpc ? huaweicloud_vpc_subnet.eni[0].id : coalesce(try(var.eni_subnet_ids[0], null), var.subnet_id)
}

# EIP for NAT Gateway
resource "huaweicloud_vpc_eip" "nat_eip" {
  publicip {
    type = "5_bgp"
  }
  
  bandwidth {
    name        = "nat-gateway-bandwidth"
    size        = 5
    share_type  = "PER"
    charge_mode = "traffic"
  }

  tags = {
    Project     = "CCE-Infrastructure"
    Environment = "Production"
    Purpose     = "NAT-Gateway"
    ManagedBy   = "Terraform"
  }
}

# Note: ELB will be created automatically by nginx-ingress addon

# NAT Gateway
resource "huaweicloud_nat_gateway" "main" {
  name                = "cce-nat-gateway"
  description         = "NAT Gateway for CCE cluster nodes"
  spec                = "1"
  vpc_id              = local.effective_vpc_id
  subnet_id           = local.effective_subnet_id

  tags = {
    Project     = "CCE-Infrastructure"
    Environment = "Production"
    Purpose     = "Node-Internet-Access"
    ManagedBy   = "Terraform"
  }
}

# SNAT Rule for node pool subnets
resource "huaweicloud_nat_snat_rule_v2" "main" {
  nat_gateway_id = huaweicloud_nat_gateway.main.id
  subnet_id      = local.effective_subnet_id
  floating_ip_id = huaweicloud_vpc_eip.nat_eip.id
  source_type    = 0
}

# EIP for CCE Cluster (kubeconfig için)
resource "huaweicloud_vpc_eip" "cluster_eip" {
  publicip {
    type = "5_bgp"
  }
  
  bandwidth {
    name        = "cce-cluster-bandwidth"
    size        = 5
    share_type  = "PER"
    charge_mode = "traffic"
  }

  tags = {
    Project     = "CCE-Infrastructure"
    Environment = "Production"
    Purpose     = "CCE-Cluster-EIP"
    ManagedBy   = "Terraform"
  }
}



module "cce_cluster" {
  source = "./cce_cluster"

  vpc_id             = local.effective_vpc_id
  subnet_id          = var.create_vpc ? huaweicloud_vpc_subnet.cluster[0].id : local.effective_subnet_id
  eni_subnet_id      = null
  service_cidr_block = var.service_cidr_block
  container_cidr_block = var.container_cidr_block
  # Hata: "cluster_eip_address" beklenmeyen bir değişken/özellik olarak algılanıyor.
  # Çözüm: Eğer cce_cluster modülünde "cluster_eip_address" değişkeni tanımlıysa, bu şekilde bırakılabilir.
  # Ancak, modülde bu değişken yoksa, bu satırı kaldırmalısınız.

  # Eğer cce_cluster/variables.tf dosyasında cluster_eip_address değişkeni tanımlıysa:
  cluster_eip_address = huaweicloud_vpc_eip.cluster_eip.address

  depends_on = [
    huaweicloud_vpc.this,
    huaweicloud_vpc_subnet.cluster,
    huaweicloud_vpc_subnet.eni
  ]
}

module "node_pools" {
  source = "./node_pool"

  cluster_id = module.cce_cluster.cluster_id
  subnet_id  = local.effective_subnet_id
}

resource "local_file" "kubeconfig" {
  filename        = "${path.module}/kubeconfig.yaml"
  content         = module.cce_cluster.kube_config_raw
  file_permission = "0600"
}

 