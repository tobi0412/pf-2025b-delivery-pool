export type PoolDiscoveryCard = {
  pool_id: number;
  name: string;
  distance_meters: number;
  operation_radius_meters: number;
  hourly_rate: number | null;
  member_counts: { riders: number; businesses: number };
  capacity: {
    max_riders: number | null;
    max_businesses: number | null;
    riders_open: number | null;
    businesses_open: number | null;
  };
  open_for_requests: boolean;
  has_capacity: boolean;
  my_request?: { id: number; status: string; created_at: string } | null;
};

export type PoolJoinRequest = {
  id: number;
  pool_id: number;
  pool_name: string;
  requester_type: string;
  requester_id: number | null;
  requester_name: string | null;
  status: string;
  message: string | null;
  rejection_reason: string | null;
  distance_meters: number | null;
  created_at: string;
  resolved_at: string | null;
  expires_at: string | null;
};

export type PoolJoinRequestCreateBody = {
  message?: string;
  terms_version: string;
  terms_accepted: boolean;
};

export type PoolJoinRequestCompleteBody = {
  reservation_requests: { slot_id: number; service_date: string }[];
};
