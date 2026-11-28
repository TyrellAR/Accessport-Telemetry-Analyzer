export interface Datalog {
  id: number;
  filename: string;
  accessport_model: string | null;
  firmware_version: string | null;
  vehicle: string | null;
  reflash_tune: string | null;
  realtime_tune: string | null;
  created_at: string;
}
