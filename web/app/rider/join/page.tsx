import { Suspense } from "react"
import RiderJoinClient from "./RiderJoinClient"

export default function RiderJoinPage() {
  return (
    <Suspense fallback={null}>
      <RiderJoinClient />
    </Suspense>
  )
}
