# Project A Node Pool Output
output "node_pool_project_a_id" {
  description = "ID of Project A node pool"
  value       = huaweicloud_cce_node_pool.project_a.id
}

# Project B Node Pool Output  
output "node_pool_project_b_id" {
  description = "ID of Project B node pool"
  value       = huaweicloud_cce_node_pool.project_b.id
}

# Backward compatibility için eski output koruması
output "node_pool_id" {
  description = "ID of first node pool (backward compatibility)"
  value       = huaweicloud_cce_node_pool.project_a.id
}
