# =============================================================================
# TERRAFORM OUTPUTS
# =============================================================================

output "cluster_id" {
  description = "CCE cluster ID"
  value       = module.cce_cluster.cluster_id
}

output "cluster_name" {
  description = "CCE cluster name"
  value       = module.cce_cluster.cluster_name
}

output "cluster_status" {
  description = "CCE cluster status"
  value       = module.cce_cluster.cluster_status
}
# output "cluster_certificate_clusters" {
#   description = "Cluster certificate data"
#   value       = module.cce_cluster.cluster_certificate_clusters
#   sensitive   = true
# }
#
# output "cluster_certificate_users" {
#   description = "User certificate data"
#   value       = module.cce_cluster.cluster_certificate_users
#   sensitive   = true
# }

output "node_pool_project_a_id" {
  description = "Project A node pool ID"
  value       = module.node_pools.node_pool_project_a_id
}

output "node_pool_project_b_id" {
  description = "Project B node pool ID"
  value       = module.node_pools.node_pool_project_b_id
}

# NAT Gateway outputs
output "nat_gateway_id" {
  description = "NAT Gateway ID"
  value       = huaweicloud_nat_gateway.main.id
}

output "nat_gateway_name" {
  description = "NAT Gateway name"
  value       = huaweicloud_nat_gateway.main.name
}

output "nat_gateway_status" {
  description = "NAT Gateway status"
  value       = huaweicloud_nat_gateway.main.status
}

output "nat_eip_address" {
  description = "NAT Gateway public IP address"
  value       = huaweicloud_vpc_eip.nat_eip.address
}

output "snat_rule_id" {
  description = "SNAT rule ID"
  value       = huaweicloud_nat_snat_rule_v2.main.id
}

# CCE Cluster EIP outputs
output "cluster_eip_address" {
  description = "CCE Cluster public IP address"
  value       = huaweicloud_vpc_eip.cluster_eip.address
}

output "cluster_eip_id" {
  description = "CCE Cluster EIP ID"
  value       = huaweicloud_vpc_eip.cluster_eip.id
}

output "kubectl_config" {
  description = "Kubectl configuration command"
  value       = "huaweicloud cce cluster describe ${module.cce_cluster.cluster_id} --region ${var.region}"
}

output "kubeconfig_path" {
  description = "Path to the generated kubeconfig file"
  value       = local_file.kubeconfig.filename
  sensitive   = true
}

output "deployment_summary" {
  description = "Deployment summary"
  value = {
    cluster_id           = module.cce_cluster.cluster_id
    cluster_name         = module.cce_cluster.cluster_name
    project_a_node_pool  = module.node_pools.node_pool_project_a_id
    project_b_node_pool  = module.node_pools.node_pool_project_b_id
    nat_gateway_id       = huaweicloud_nat_gateway.main.id
    nat_eip_address      = huaweicloud_vpc_eip.nat_eip.address
    cluster_eip_address  = huaweicloud_vpc_eip.cluster_eip.address
    vpc_id               = local.effective_vpc_id
    subnet_id            = local.effective_subnet_id
    region              = var.region
    environment         = var.environment
  }
} 