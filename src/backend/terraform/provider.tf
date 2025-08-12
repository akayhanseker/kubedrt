# =============================================================================
# TERRAFORM PROVIDERS
# =============================================================================

terraform {
  required_providers {
    huaweicloud = {
      source  = "huaweicloud/huaweicloud"
      version = ">= 1.77.0"
    }
    local = {
      source  = "hashicorp/local"
      version = ">= 2.4.0"
    }
    # kubernetes = {
    #   source  = "hashicorp/kubernetes"
    #   version = "~> 2.25.0"
    # }
  }
  required_version = ">= 1.0"
}

provider "huaweicloud" {
  region = var.region
  
  endpoints = {
    # CCE için doğru endpoint
    cce = "https://cce.tr-central-201.myhuaweicloud.com"
  }
}

# Kubernetes provider will be configured after cluster creation
# provider "kubernetes" {
#   host                   = var.kube_host
#   token                  = var.kube_token
#   cluster_ca_certificate = base64decode(var.kube_ca)
# }

# Note: Data source moved to main.tf

# Kubernetes provider will be configured after cluster creation
# provider "kubernetes" {
#   host                   = var.kube_host
#   token                  = var.kube_token
#   cluster_ca_certificate = base64decode(var.kube_ca)
# } 