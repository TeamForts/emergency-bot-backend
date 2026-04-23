export interface LogEntry {
  id: string;
  userId: number;
  role: string;
  message: string;
  incidentType?: string;
  timestamp: Date;
  resolved: boolean;
}

export interface PendingRequest {
  id: string;
  userId: number;
  message: string;
  timestamp: Date;
}