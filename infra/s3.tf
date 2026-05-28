data "aws_caller_identity" "current" {}

resource "aws_s3_bucket" "cash_compensation_proofs" {
  bucket = "${local.name_prefix}-cash-compensation-proofs-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_public_access_block" "cash_compensation_proofs" {
  bucket = aws_s3_bucket.cash_compensation_proofs.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "cash_compensation_proofs" {
  bucket = aws_s3_bucket.cash_compensation_proofs.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_versioning" "cash_compensation_proofs" {
  bucket = aws_s3_bucket.cash_compensation_proofs.id

  versioning_configuration {
    status = "Enabled"
  }
}
