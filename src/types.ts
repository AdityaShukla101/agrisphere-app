export type PageRoute =
  | 'dashboard'
  | 'farms'
  | 'farm-detail'
  | 'devices'
  | 'environment'
  | 'irrigation'
  | 'crops'
  | 'assistant'
  | 'alerts'
  | 'analytics'
  | 'settings';

export interface UserProfile {
  id: number;
  email: string;
  displayName: string | null;
  role: string;
  unitTemp: 'C' | 'F';
  timezone: string;
  notificationsEmail: boolean;
  notificationsAlerts: boolean;
  autoRefreshSec: number;
  createdAt?: string;
}

export interface Farm {
  id: number;
  userId: number;
  name: string;
  location: string;
  totalAreaHa: number;
  farmType: string;
  imageUrl: string | null;
  notes: string | null;
  createdAt: string;
}

export interface Field {
  id: number;
  farmId: number;
  userId: number;
  name: string;
  areaHa: number;
  soilType: string;
  cropType: string;
  plantingDate: string | null;
  growthStage: string;
  targetMoistureMin: number;
  targetMoistureMax: number;
  targetTempMin: number;
  targetTempMax: number;
  targetHumidityMin: number;
  targetHumidityMax: number;
  targetPhMin: number;
  targetPhMax: number;
  targetEcMin: number;
  targetEcMax: number;
  irrigationMode: 'manual' | 'automatic' | 'scheduled';
  pumpActive: boolean;
  tankLevelPct: number;
  maxPumpMinutes: number;
  autoThresholdPct: number;
  scheduleEnabled: boolean;
  scheduleTime: string;
  scheduleDurationMin: number;
  createdAt: string;
}

export interface CropProfile {
  id: number;
  userId: number;
  cropName: string;
  category: string;
  targetMoistureMin: number;
  targetMoistureMax: number;
  targetTempMin: number;
  targetTempMax: number;
  targetHumidityMin: number;
  targetHumidityMax: number;
  targetPhMin: number;
  targetPhMax: number;
  targetEcMin: number;
  targetEcMax: number;
  lightTargetLux: number;
  waterNeedsLitersPerDay: number;
  notes: string | null;
}

export interface IoTDevice {
  id: number;
  userId: number;
  farmId: number;
  fieldId: number | null;
  deviceUid: string;
  name: string;
  deviceType: string;
  hardwarePlatform: string;
  protocol: string;
  firmwareVersion: string;
  apiKeyPrefix: string;
  isSimulated: boolean;
  status: 'online' | 'warning' | 'offline';
  batteryPct: number | null;
  rssiDbm: number | null;
  lastSeenAt: string | null;
  locationLabel: string | null;
  createdAt: string;
}

export interface SensorReading {
  id: number;
  farmId: number;
  fieldId: number;
  deviceId: number | null;
  recordedAt: string;
  source: string;
  airTempC: number | null;
  humidityPct: number | null;
  soilMoisturePct: number | null;
  soilTempC: number | null;
  soilPh: number | null;
  soilEcDsM: number | null;
  lightLux: number | null;
  rainfallMm: number | null;
}

export interface IrrigationEvent {
  id: number;
  farmId: number;
  fieldId: number;
  action: string;
  mode: string;
  durationMin: number | null;
  waterLiters: number | null;
  moistureBeforePct: number | null;
  moistureAfterPct: number | null;
  isSimulated: boolean;
  triggeredBy: string;
  notes: string | null;
  createdAt: string;
}

export interface AlertItem {
  id: number;
  farmId: number;
  fieldId: number | null;
  deviceId: number | null;
  severity: 'critical' | 'warning' | 'info';
  category: string;
  title: string;
  message: string;
  recommendedAction: string;
  status: 'active' | 'acknowledged' | 'resolved';
  isSimulated: boolean;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AiChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  farmId: number | null;
  createdAt: string;
}

export interface WorkspaceData {
  user: UserProfile;
  farms: Farm[];
  fields: Field[];
  cropProfiles: CropProfile[];
  devices: IoTDevice[];
  alerts: AlertItem[];
  irrigationEvents: IrrigationEvent[];
  latestByField: Record<number, SensorReading>;
  recentReadings: SensorReading[];
}
