terraform {
  required_providers {
    huaweicloud = {
      source  = "huaweicloud/huaweicloud"
      version = ">= 1.77.0"
    }
  }
}

  # Node Pool 1 - Proje A için
resource "huaweicloud_cce_node_pool" "project_a" {
  cluster_id         = var.cluster_id
  availability_zone  = "tr-central-201a"
  flavor_id          = "c6ne.2xlarge.4"
  initial_node_count = 1
  min_node_count     = 1
  max_node_count     = 10
  password           = "hwtest123"
  name               = "nodepool-project-a"
  os                 = "EulerOS 2.9"
  region             = "tr-central-201"
  runtime            = "containerd"
  charging_mode      = "postPaid"
  subnet_id          = var.subnet_id

  # Kubernetes Labels - Pod scheduling için
  labels = {
    project     = "project-a"
    environment = "production"
    team        = "team-a"
    role        = "application"
  }

  # Cloud Tags - Kaynak yönetimi için
  tags = {
    Project     = "ProjectA"
    Environment = "Production"
    Team        = "TeamA"
    NodePool    = "project-a-pool"
    Purpose     = "Application-Workloads"
  }

  data_volumes {
    size       = 100
    volumetype = "SSD"
  }

  root_volume {
    size       = 50
    volumetype = "SSD"
  }
}

  # Node Pool 2 - Proje B için
resource "huaweicloud_cce_node_pool" "project_b" {
  cluster_id         = var.cluster_id
  availability_zone  = "tr-central-201a"
  flavor_id          = "c6ne.2xlarge.4"
  initial_node_count = 1
  min_node_count     = 1
  max_node_count     = 10
  password           = "hwtest123"
  name               = "nodepool-project-b"
  os                 = "EulerOS 2.9"
  region             = "tr-central-201"
  runtime            = "containerd"
  charging_mode      = "postPaid"
  subnet_id          = var.subnet_id

  # Kubernetes Labels - Pod scheduling için
  labels = {
    project     = "project-b"
    environment = "production"
    team        = "team-b"
    role        = "database"
  }

  # Cloud Tags - Kaynak yönetimi için
  tags = {
    Project     = "ProjectB"
    Environment = "Production"
    Team        = "TeamB"
    NodePool    = "project-b-pool"
    Purpose     = "Database-Workloads"
  }

  data_volumes {
    size       = 100
    volumetype = "SSD"
  }

  root_volume {
    size       = 50
    volumetype = "SSD"
  }
}
