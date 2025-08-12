variable "vpc_id" {
  type = string
}

variable "subnet_id" {
  type = string
}

variable "eni_subnet_id" {
  description = "(Deprecated for vpc-router) keep for compatibility, unused when container_network_type=vpc-router"
  type        = string
  default     = null
}

variable "service_cidr_block" {
  type = string
}

variable "cluster_eip_address" {
  description = "EIP address for CCE cluster access"
  type        = string
  default     = null
}

variable "container_cidr_block" {
  description = "CIDR for container network (must not overlap with VPC CIDR). e.g., 172.16.0.0/16"
  type        = string
  default     = "172.16.0.0/16"
}

# Optional: if provider requires EIP id instead of address, enable this and wire from root
# variable "cluster_eip_id" {
#   description = "EIP id for CCE cluster access"
#   type        = string
#   default     = null
# }
