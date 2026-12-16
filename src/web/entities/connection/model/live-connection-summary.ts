import type { ConnectionStatus } from '@/types.ts';

export interface LiveConnection {
  id: string;
  providerId?: string;
  platform: string;
  channel: string;
  status: ConnectionStatus;
}
