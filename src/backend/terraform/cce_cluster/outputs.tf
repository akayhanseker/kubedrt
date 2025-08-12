output "cluster_id" {
  description = "ID of the CCE cluster"
  value       = huaweicloud_cce_cluster.main.id
}

output "cluster_name" {
  description = "Name of the CCE cluster"
  value       = huaweicloud_cce_cluster.main.name
}

output "cluster_status" {
  description = "Status of the CCE cluster"
  value       = huaweicloud_cce_cluster.main.status
}

output "cluster_certificate_clusters" {
  description = "Cluster certificate data and keys"
  value       = huaweicloud_cce_cluster.main.certificate_clusters
  sensitive   = true
}

output "cluster_certificate_users" {
  description = "User certificate data and keys"
  value       = huaweicloud_cce_cluster.main.certificate_users
  sensitive   = true
}

output "kube_config_raw" {
  description = "Raw kubeconfig content for the CCE cluster"
  value       = huaweicloud_cce_cluster.main.kube_config_raw
  sensitive   = true
}
