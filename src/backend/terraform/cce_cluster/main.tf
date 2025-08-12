terraform {
  required_providers {
    huaweicloud = {
      source = "huaweicloud/huaweicloud"
    }
  }
}

resource "huaweicloud_cce_cluster" "main" {
  name                   = "cluster-test"
  flavor_id              = "cce.s2.small"
  cluster_version        = "v1.31"
  vpc_id                 = var.vpc_id
  subnet_id              = var.subnet_id
  authentication_mode    = "rbac"
  container_network_type = "vpc-router"
  container_network_cidr = var.container_cidr_block
  service_network_cidr   = var.service_cidr_block 
  charging_mode          = "postPaid"

  # EIP for cluster access
  eip = var.cluster_eip_address

  tags = {
    Project     = "CCE-Infrastructure"
    Environment = "Production"
    Team        = "Infrastructure"
    ManagedBy   = "Terraform"
  }

  masters {
    availability_zone = "tr-central-201a"
  }
  masters {
    availability_zone = "tr-central-201a"
  }
  masters {
    availability_zone = "tr-central-201a"
  }

}

