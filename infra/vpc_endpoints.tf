# Tráfico S3 desde subnets de ECS sin salir por Internet (comprobantes spec 022).
data "aws_route_tables" "vpc" {
  vpc_id = data.aws_vpc.default.id
}

resource "aws_vpc_endpoint" "s3" {
  vpc_id            = data.aws_vpc.default.id
  service_name      = "com.amazonaws.${var.aws_region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = data.aws_route_tables.vpc.ids

  tags = {
    Name    = "${local.name_prefix}-s3"
    Purpose = "cash-compensation-proofs"
  }
}
