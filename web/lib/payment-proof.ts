/** Datos mínimos para saber si hay comprobante descargable. */
export type PaymentProofInfo = {
  has_proof?: boolean
  proof_uploaded_at?: string | null
}

export function hasUploadedProof(item: PaymentProofInfo | null | undefined): boolean {
  return Boolean(item?.has_proof)
}
