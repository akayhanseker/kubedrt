# =============================================================================
# TERRAFORM VARIABLES
# =============================================================================

variable "vpc_id" {
  description = "VPC ID where CCE cluster will be created"
  type        = string
  default     = null
}

variable "subnet_id" {
  description = "Subnet ID for CCE cluster"
  type        = string
  default     = null
}

variable "eni_subnet_ids" {
  description = "ENI subnet IDs for Turbo cluster"
  type        = list(string)
  default     = null
}

variable "service_cidr_block" {
  description = "CIDR block for Kubernetes services"
  type        = string
  default     = "10.247.0.0/16"
}

variable "container_cidr_block" {
  description = "CIDR for container network (must not overlap with VPC CIDR). e.g., 172.16.0.0/16"
  type        = string
  default     = "172.21.0.0/16"
}

variable "region" {
  description = "Huawei Cloud region"
  type        = string
  default     = "tr-central-201"
}

variable "project_name" {
  description = "Project name for tagging"
  type        = string
  default     = "huawei-cce-project"
}

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "production"
}

# Optional VPC creation toggles and CIDRs (for tr-central-201 / Ankara)
variable "create_vpc" {
  description = "If true, create a new VPC and subnets and use them. If false, use provided IDs."
  type        = bool
  default     = false
}

variable "vpc_cidr" {
  description = "CIDR block of the VPC to create when create_vpc is true"
  type        = string
  default     = "10.0.0.0/16"
}

variable "cluster_subnet_cidr" {
  description = "CIDR block of the cluster subnet to create when create_vpc is true"
  type        = string
  default     = "10.0.1.0/24"
}

variable "eni_subnet_cidr" {
  description = "CIDR block of the ENI subnet to create when create_vpc is true"
  type        = string
  default     = "10.0.2.0/24"
}

variable "availability_zone" {
  description = "Availability zone for subnets in tr-central-201"
  type        = string
  default     = "tr-central-201a"
}

# Aşağıdaki Kubernetes Provider değişkenleri şimdilik yoruma alındı.
# variable "kube_host" {
#   description = "Kubernetes cluster host"
#   type        = string
#   default     = ""
# }

# variable "kube_token" {
#   description = "Kubernetes cluster token"
#   type        = string
#   default     = ""
#   sensitive   = true
# }

# variable "kube_ca" {
#   description = "Kubernetes cluster CA certificate"
#   type        = string
#   default     = ""
#   sensitive   = true
# } 