export type ShiftSlotAvailability = {
  slot_id: number;
  pool_id: number;
  service_date: string;
  day_of_week?: string | null;
  start_time: string;
  end_time: string;
  label: string | null;
  max_motorcycles: number;
  booked_count: number;
  spots_remaining: number;
};
