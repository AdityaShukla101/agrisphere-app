import crypto from 'node:crypto';
import { z } from 'zod';

export type IotProtocol = 'HTTP' | 'MQTT';

export const telemetryPayloadSchema = z.object({
  deviceUid: z.string().trim().min(3).max(80),
  airTempC: z.number().min(-40).max(75).optional(),
  humidityPct: z.number().min(0).max(100).optional(),
  soilMoisturePct: z.number().min(0).max(100).optional(),
  soilTempC: z.number().min(-20).max(65).optional(),
  soilPh: z.number().min(0).max(14).optional(),
  soilEcDsM: z.number().min(0).max(20).optional(),
  lightLux: z.number().min(0).max(200000).optional(),
  rainfallMm: z.number().min(0).max(500).optional(),
  batteryPct: z.number().min(0).max(100).optional(),
  rssiDbm: z.number().int().min(-130).max(0).optional(),
  protocol: z.enum(['HTTP', 'MQTT']).optional(),
});

export type TelemetryPayload = z.infer<typeof telemetryPayloadSchema>;

export interface DeviceCommand {
  commandId: string;
  deviceUid: string;
  action: 'PUMP_ON' | 'PUMP_OFF' | 'EMERGENCY_STOP' | 'PING' | 'READ_NOW';
  durationMin?: number;
  issuedAt: string;
  deliveryMode: 'simulated_loopback' | 'http_webhook' | 'mqtt_topic';
  targetEndpoint: string;
  status: 'simulated' | 'queued';
}

export function generateDeviceApiKey(): {
  plainKey: string;
  prefix: string;
  hash: string;
} {
  const token = crypto.randomBytes(24).toString('base64url');
  const plainKey = `agr_${token}`;
  const prefix = `${plainKey.slice(0, 10)}...`;
  const hash = hashDeviceApiKey(plainKey);
  return { plainKey, prefix, hash };
}

export function hashDeviceApiKey(plainKey: string): string {
  return crypto.createHash('sha256').update(plainKey).digest('hex');
}

export function verifyDeviceApiKey(plainKey: string, storedHash: string): boolean {
  const computed = hashDeviceApiKey(plainKey);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Hardware integration adapter contract.
 * Keeps ESP32 HTTP / MQTT communication cleanly decoupled from React UI components.
 * Simulated devices never invoke physical relays or external brokers.
 */
export function buildDeviceCommandEnvelope(params: {
  deviceUid: string;
  protocol: string;
  isSimulated: boolean;
  action: DeviceCommand['action'];
  durationMin?: number;
}): DeviceCommand {
  const isMqtt = params.protocol.toUpperCase() === 'MQTT';
  return {
    commandId: `cmd_${crypto.randomBytes(6).toString('hex')}`,
    deviceUid: params.deviceUid,
    action: params.action,
    durationMin: params.durationMin,
    issuedAt: new Date().toISOString(),
    deliveryMode: params.isSimulated
      ? 'simulated_loopback'
      : isMqtt
        ? 'mqtt_topic'
        : 'http_webhook',
    targetEndpoint: isMqtt
      ? `agrisphere/devices/${params.deviceUid}/commands`
      : `/api/iot/devices/${params.deviceUid}/commands`,
    status: params.isSimulated ? 'simulated' : 'queued',
  };
}

export function buildEsp32IntegrationSpec(appUrl: string, deviceUid: string) {
  const cleanBase = appUrl.replace(/\/$/, '') || 'https://your-agrisphere-host';
  return {
    httpEndpoint: `${cleanBase}/api/iot/ingest`,
    authHeader: 'X-Device-Key: agr_<your-device-key>',
    sampleJsonPayload: {
      deviceUid,
      airTempC: 24.3,
      humidityPct: 62.5,
      soilMoisturePct: 54.0,
      soilTempC: 20.8,
      soilPh: 6.4,
      soilEcDsM: 1.75,
      lightLux: 38200,
      rainfallMm: 0.0,
      batteryPct: 86,
      rssiDbm: -61,
      protocol: 'HTTP',
    },
    mqttTopics: {
      telemetry: `agrisphere/devices/${deviceUid}/telemetry`,
      status: `agrisphere/devices/${deviceUid}/status`,
      commands: `agrisphere/devices/${deviceUid}/commands`,
    },
  };
}
