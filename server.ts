import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  aiMessages,
  alerts,
  cropProfiles,
  devices,
  farms,
  fields,
  irrigationEvents,
  sensorReadings,
  users,
} from './src/db/schema.ts';
import { ensureDemoDataForUser, getOrCreateUser } from './src/db/seed.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  buildDeviceCommandEnvelope,
  buildEsp32IntegrationSpec,
  generateDeviceApiKey,
  telemetryPayloadSchema,
  verifyDeviceApiKey,
} from './src/lib/iot-adapter.ts';
import { askAgronomyAssistant } from './src/lib/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

// Helper to resolve authenticated DB user row
async function resolveDbUser(req: AuthRequest) {
  const decoded = req.user!;
  const email = decoded.email ?? `${decoded.uid}@agrisphere.local`;
  const name = typeof decoded.name === 'string' ? decoded.name : undefined;
  return getOrCreateUser(decoded.uid, email, name);
}

function sanitizeDevice(d: typeof devices.$inferSelect) {
  const { apiKeyHash: _hash, ...safe } = d;
  return safe;
}

function parseId(raw: string | string[] | undefined): number | null {
  const str = Array.isArray(raw) ? raw[0] : raw;
  if (!str) return null;
  const n = Number(str);
  return Number.isInteger(n) && n > 0 ? n : null;
}

const handleRouteError = (res: Response, err: unknown, fallback: string) => {
  console.error(fallback, err);
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: err.issues[0]?.message || 'Invalid input payload.' });
    return;
  }
  const msg = err instanceof Error ? err.message : fallback;
  res.status(500).json({ error: msg || fallback });
};

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'agrisphere' });
});

// Public-facing ESP32 HTTP telemetry ingestion endpoint (authenticated via X-Device-Key)
app.post('/api/iot/ingest', async (req: Request, res: Response) => {
  try {
    const deviceKey = req.header('X-Device-Key') ?? '';
    if (!deviceKey.startsWith('agr_')) {
      res.status(401).json({ error: 'Missing or invalid X-Device-Key header.' });
      return;
    }

    const payload = telemetryPayloadSchema.parse(req.body);
    const [device] = await db
      .select()
      .from(devices)
      .where(eq(devices.deviceUid, payload.deviceUid))
      .limit(1);

    if (!device || !verifyDeviceApiKey(deviceKey, device.apiKeyHash)) {
      res.status(401).json({ error: 'Unauthorized device credentials.' });
      return;
    }

    if (!device.fieldId) {
      res.status(400).json({ error: 'Device must be assigned to a field before sending telemetry.' });
      return;
    }

    const source = payload.protocol === 'MQTT' ? 'esp32_mqtt' : 'esp32_http';

    await db
      .update(devices)
      .set({
        isSimulated: false,
        status: 'online',
        batteryPct: payload.batteryPct ?? device.batteryPct,
        rssiDbm: payload.rssiDbm ?? device.rssiDbm,
        lastSeenAt: new Date(),
      })
      .where(eq(devices.id, device.id));

    const [inserted] = await db
      .insert(sensorReadings)
      .values({
        userId: device.userId,
        farmId: device.farmId,
        fieldId: device.fieldId,
        deviceId: device.id,
        recordedAt: new Date(),
        source,
        airTempC: payload.airTempC ?? null,
        humidityPct: payload.humidityPct ?? null,
        soilMoisturePct: payload.soilMoisturePct ?? null,
        soilTempC: payload.soilTempC ?? null,
        soilPh: payload.soilPh ?? null,
        soilEcDsM: payload.soilEcDsM ?? null,
        lightLux: payload.lightLux ?? null,
        rainfallMm: payload.rainfallMm ?? null,
      })
      .returning();

    res.status(201).json({ accepted: true, readingId: inserted.id, source });
  } catch (err) {
    handleRouteError(res, err, 'Failed to ingest device telemetry.');
  }
});

// All workspace endpoints require Firebase Auth Bearer ID token
app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    await ensureDemoDataForUser(dbUser.id);

    const [freshUser] = await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
        unitTemp: users.unitTemp,
        timezone: users.timezone,
        notificationsEmail: users.notificationsEmail,
        notificationsAlerts: users.notificationsAlerts,
        autoRefreshSec: users.autoRefreshSec,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, dbUser.id))
      .limit(1);

    const userFarms = await db
      .select()
      .from(farms)
      .where(eq(farms.userId, dbUser.id))
      .orderBy(asc(farms.id));

    const userFields = await db
      .select()
      .from(fields)
      .where(eq(fields.userId, dbUser.id))
      .orderBy(asc(fields.id));

    const userCrops = await db
      .select()
      .from(cropProfiles)
      .where(eq(cropProfiles.userId, dbUser.id))
      .orderBy(asc(cropProfiles.cropName));

    const userDevices = await db
      .select()
      .from(devices)
      .where(eq(devices.userId, dbUser.id))
      .orderBy(asc(devices.id));

    const userAlerts = await db
      .select()
      .from(alerts)
      .where(eq(alerts.userId, dbUser.id))
      .orderBy(desc(alerts.createdAt))
      .limit(100);

    const userIrrigation = await db
      .select()
      .from(irrigationEvents)
      .where(eq(irrigationEvents.userId, dbUser.id))
      .orderBy(desc(irrigationEvents.createdAt))
      .limit(50);

    const since24h = new Date(Date.now() - 24 * 3600_000);
    const recentReadings = await db
      .select()
      .from(sensorReadings)
      .where(and(eq(sensorReadings.userId, dbUser.id), gte(sensorReadings.recordedAt, since24h)))
      .orderBy(desc(sensorReadings.recordedAt));

    // Compute latest reading per field
    const latestByField: Record<number, typeof sensorReadings.$inferSelect> = {};
    for (const r of recentReadings) {
      if (!latestByField[r.fieldId]) {
        latestByField[r.fieldId] = r;
      }
    }

    // Fallback if a newly created or older field has readings older than 24h
    const missingFieldIds = userFields
      .map((f) => f.id)
      .filter((fid) => !latestByField[fid]);
    if (missingFieldIds.length > 0) {
      const olderReadings = await db
        .select()
        .from(sensorReadings)
        .where(
          and(
            eq(sensorReadings.userId, dbUser.id),
            inArray(sensorReadings.fieldId, missingFieldIds),
          ),
        )
        .orderBy(desc(sensorReadings.recordedAt))
        .limit(100);
      for (const r of olderReadings) {
        if (!latestByField[r.fieldId]) {
          latestByField[r.fieldId] = r;
        }
      }
    }

    res.json({
      user: freshUser,
      farms: userFarms,
      fields: userFields,
      cropProfiles: userCrops,
      devices: userDevices.map(sanitizeDevice),
      alerts: userAlerts,
      irrigationEvents: userIrrigation,
      latestByField,
      recentReadings: recentReadings.slice(0, 160),
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load workspace data.');
  }
});

// User settings
const settingsSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  unitTemp: z.enum(['C', 'F']).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
  notificationsEmail: z.boolean().optional(),
  notificationsAlerts: z.boolean().optional(),
  autoRefreshSec: z.number().int().min(15).max(600).optional(),
});

app.patch('/api/settings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const data = settingsSchema.parse(req.body);
    const [updated] = await db
      .update(users)
      .set(data)
      .where(eq(users.id, dbUser.id))
      .returning({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
        unitTemp: users.unitTemp,
        timezone: users.timezone,
        notificationsEmail: users.notificationsEmail,
        notificationsAlerts: users.notificationsAlerts,
        autoRefreshSec: users.autoRefreshSec,
      });
    res.json({ user: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to save preferences.');
  }
});

// Farms CRUD
const farmSchema = z.object({
  name: z.string().trim().min(2).max(100),
  location: z.string().trim().min(2).max(120),
  totalAreaHa: z.number().positive().max(100000),
  farmType: z.enum(['Greenhouse', 'Open Field', 'Orchard', 'Hydroponics', 'Garden']),
  notes: z.string().max(600).optional().nullable(),
});

app.post('/api/farms', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const data = farmSchema.parse(req.body);
    const imageUrl =
      data.farmType === 'Greenhouse' || data.farmType === 'Hydroponics'
        ? '/src/assets/images/farm_valley_greenhouse_1797749468997.jpg'
        : data.farmType === 'Garden'
          ? '/src/assets/images/farm_drip_bed_1797749470037.jpg'
          : '/src/assets/images/farm_highland_orchard_1797749470797.jpg';

    const [created] = await db
      .insert(farms)
      .values({
        userId: dbUser.id,
        name: data.name,
        location: data.location,
        totalAreaHa: data.totalAreaHa,
        farmType: data.farmType,
        imageUrl,
        notes: data.notes ?? '',
      })
      .returning();

    res.status(201).json({ farm: created });
  } catch (err) {
    handleRouteError(res, err, 'Failed to create farm.');
  }
});

app.patch('/api/farms/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const farmId = parseId(req.params.id);
    if (!farmId) {
      res.status(400).json({ error: 'Invalid farm ID.' });
      return;
    }
    const data = farmSchema.partial().parse(req.body);
    const [updated] = await db
      .update(farms)
      .set(data)
      .where(and(eq(farms.id, farmId), eq(farms.userId, dbUser.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Farm not found.' });
      return;
    }
    res.json({ farm: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update farm.');
  }
});

app.delete('/api/farms/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const farmId = parseId(req.params.id);
    if (!farmId) {
      res.status(400).json({ error: 'Invalid farm ID.' });
      return;
    }
    const [deleted] = await db
      .delete(farms)
      .where(and(eq(farms.id, farmId), eq(farms.userId, dbUser.id)))
      .returning({ id: farms.id });
    if (!deleted) {
      res.status(404).json({ error: 'Farm not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (err) {
    handleRouteError(res, err, 'Failed to delete farm.');
  }
});

// Fields CRUD
const fieldSchema = z.object({
  farmId: z.number().int().positive(),
  name: z.string().trim().min(2).max(100),
  areaHa: z.number().positive().max(10000),
  soilType: z.string().trim().min(2).max(60).default('Loam'),
  cropType: z.string().trim().min(2).max(80),
  plantingDate: z.string().trim().max(20).optional().nullable(),
  growthStage: z.string().trim().min(2).max(50).default('Vegetative'),
  targetMoistureMin: z.number().min(0).max(100).default(45),
  targetMoistureMax: z.number().min(0).max(100).default(70),
  targetTempMin: z.number().min(-10).max(50).default(18),
  targetTempMax: z.number().min(-10).max(60).default(28),
  targetHumidityMin: z.number().min(0).max(100).default(55),
  targetHumidityMax: z.number().min(0).max(100).default(75),
  targetPhMin: z.number().min(0).max(14).default(6.0),
  targetPhMax: z.number().min(0).max(14).default(7.0),
  targetEcMin: z.number().min(0).max(15).default(1.2),
  targetEcMax: z.number().min(0).max(15).default(2.4),
});

app.post('/api/fields', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const data = fieldSchema.parse(req.body);
    const [farm] = await db
      .select({ id: farms.id })
      .from(farms)
      .where(and(eq(farms.id, data.farmId), eq(farms.userId, dbUser.id)))
      .limit(1);
    if (!farm) {
      res.status(404).json({ error: 'Selected farm not found.' });
      return;
    }
    const [created] = await db
      .insert(fields)
      .values({ ...data, userId: dbUser.id })
      .returning();

    // Seed an initial simulated baseline reading so dashboard cards render immediately
    await db.insert(sensorReadings).values({
      userId: dbUser.id,
      farmId: created.farmId,
      fieldId: created.id,
      source: 'simulated',
      airTempC: Number(((created.targetTempMin + created.targetTempMax) / 2).toFixed(1)),
      humidityPct: Number(((created.targetHumidityMin + created.targetHumidityMax) / 2).toFixed(1)),
      soilMoisturePct: Number(((created.targetMoistureMin + created.targetMoistureMax) / 2).toFixed(1)),
      soilTempC: Number((((created.targetTempMin + created.targetTempMax) / 2) - 2.4).toFixed(1)),
      soilPh: Number(((created.targetPhMin + created.targetPhMax) / 2).toFixed(2)),
      soilEcDsM: Number(((created.targetEcMin + created.targetEcMax) / 2).toFixed(2)),
      lightLux: 29500,
      rainfallMm: 0,
    });

    res.status(201).json({ field: created });
  } catch (err) {
    handleRouteError(res, err, 'Failed to register field.');
  }
});

app.patch('/api/fields/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const fieldId = parseId(req.params.id);
    if (!fieldId) {
      res.status(400).json({ error: 'Invalid field ID.' });
      return;
    }
    const data = fieldSchema.partial().omit({ farmId: true }).parse(req.body);
    const [updated] = await db
      .update(fields)
      .set(data)
      .where(and(eq(fields.id, fieldId), eq(fields.userId, dbUser.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Field not found.' });
      return;
    }
    res.json({ field: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update field.');
  }
});

app.delete('/api/fields/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const fieldId = parseId(req.params.id);
    if (!fieldId) {
      res.status(400).json({ error: 'Invalid field ID.' });
      return;
    }
    const [deleted] = await db
      .delete(fields)
      .where(and(eq(fields.id, fieldId), eq(fields.userId, dbUser.id)))
      .returning({ id: fields.id });
    if (!deleted) {
      res.status(404).json({ error: 'Field not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (err) {
    handleRouteError(res, err, 'Failed to delete field.');
  }
});

// Crop Profiles CRUD
const cropProfileSchema = z.object({
  cropName: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(60),
  targetMoistureMin: z.number().min(0).max(100),
  targetMoistureMax: z.number().min(0).max(100),
  targetTempMin: z.number().min(-10).max(50),
  targetTempMax: z.number().min(-10).max(60),
  targetHumidityMin: z.number().min(0).max(100),
  targetHumidityMax: z.number().min(0).max(100),
  targetPhMin: z.number().min(0).max(14),
  targetPhMax: z.number().min(0).max(14),
  targetEcMin: z.number().min(0).max(15),
  targetEcMax: z.number().min(0).max(15),
  lightTargetLux: z.number().min(0).max(200000).default(35000),
  waterNeedsLitersPerDay: z.number().min(0).max(50000).default(180),
  notes: z.string().max(600).optional().nullable(),
});

app.post('/api/crops', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const data = cropProfileSchema.parse(req.body);
    const [created] = await db
      .insert(cropProfiles)
      .values({ ...data, userId: dbUser.id })
      .returning();
    res.status(201).json({ cropProfile: created });
  } catch (err) {
    handleRouteError(res, err, 'Failed to create crop profile.');
  }
});

app.patch('/api/crops/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid crop profile ID.' });
      return;
    }
    const data = cropProfileSchema.partial().parse(req.body);
    const [updated] = await db
      .update(cropProfiles)
      .set(data)
      .where(and(eq(cropProfiles.id, id), eq(cropProfiles.userId, dbUser.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Crop profile not found.' });
      return;
    }
    res.json({ cropProfile: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update crop profile.');
  }
});

app.delete('/api/crops/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid crop profile ID.' });
      return;
    }
    const [deleted] = await db
      .delete(cropProfiles)
      .where(and(eq(cropProfiles.id, id), eq(cropProfiles.userId, dbUser.id)))
      .returning({ id: cropProfiles.id });
    if (!deleted) {
      res.status(404).json({ error: 'Crop profile not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (err) {
    handleRouteError(res, err, 'Failed to delete crop profile.');
  }
});

// Devices CRUD & ESP32 integration specs
const deviceCreateSchema = z.object({
  farmId: z.number().int().positive(),
  fieldId: z.number().int().positive().nullable().optional(),
  name: z.string().trim().min(2).max(100),
  deviceType: z.enum(['Soil Node', 'Weather Station', 'Pump Controller', 'Greenhouse Hub']),
  hardwarePlatform: z.string().trim().min(2).max(60).default('ESP32-WROOM-32'),
  protocol: z.enum(['HTTP', 'MQTT']).default('HTTP'),
  isSimulated: z.boolean().default(true),
  locationLabel: z.string().trim().max(100).optional(),
});

app.post('/api/devices', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const data = deviceCreateSchema.parse(req.body);

    const [farm] = await db
      .select({ id: farms.id })
      .from(farms)
      .where(and(eq(farms.id, data.farmId), eq(farms.userId, dbUser.id)))
      .limit(1);
    if (!farm) {
      res.status(404).json({ error: 'Farm not found.' });
      return;
    }

    if (data.fieldId) {
      const [field] = await db
        .select({ id: fields.id })
        .from(fields)
        .where(
          and(
            eq(fields.id, data.fieldId),
            eq(fields.farmId, data.farmId),
            eq(fields.userId, dbUser.id),
          ),
        )
        .limit(1);
      if (!field) {
        res.status(404).json({ error: 'Selected field does not belong to this farm.' });
        return;
      }
    }

    const { plainKey, prefix, hash } = generateDeviceApiKey();
    const randomTag = Math.floor(100 + Math.random() * 900);
    const deviceUid = `ESP32-${dbUser.id}-${Date.now().toString(36).toUpperCase().slice(-4)}-${randomTag}`;

    const [created] = await db
      .insert(devices)
      .values({
        userId: dbUser.id,
        farmId: data.farmId,
        fieldId: data.fieldId ?? null,
        deviceUid,
        name: data.name,
        deviceType: data.deviceType,
        hardwarePlatform: data.hardwarePlatform,
        protocol: data.protocol,
        apiKeyPrefix: prefix,
        apiKeyHash: hash,
        isSimulated: data.isSimulated,
        status: data.isSimulated ? 'online' : 'offline',
        batteryPct: data.isSimulated ? 96 : null,
        rssiDbm: data.isSimulated ? -60 : null,
        lastSeenAt: data.isSimulated ? new Date() : null,
        locationLabel: data.locationLabel ?? '',
      })
      .returning();

    res.status(201).json({
      device: sanitizeDevice(created),
      plainApiKey: plainKey, // Shown once on creation for ESP32 firmware configuration
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to register device.');
  }
});

app.patch('/api/devices/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid device ID.' });
      return;
    }
    const patchSchema = z.object({
      name: z.string().trim().min(2).max(100).optional(),
      fieldId: z.number().int().positive().nullable().optional(),
      protocol: z.enum(['HTTP', 'MQTT']).optional(),
      status: z.enum(['online', 'warning', 'offline']).optional(),
      locationLabel: z.string().trim().max(100).optional(),
    });
    const data = patchSchema.parse(req.body);
    if (data.fieldId) {
      const [field] = await db
        .select({ id: fields.id })
        .from(fields)
        .where(and(eq(fields.id, data.fieldId), eq(fields.userId, dbUser.id)))
        .limit(1);
      if (!field) {
        res.status(404).json({ error: 'Field not found.' });
        return;
      }
    }
    const [updated] = await db
      .update(devices)
      .set(data)
      .where(and(eq(devices.id, id), eq(devices.userId, dbUser.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Device not found.' });
      return;
    }
    res.json({ device: sanitizeDevice(updated) });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update device.');
  }
});

app.delete('/api/devices/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid device ID.' });
      return;
    }
    const [deleted] = await db
      .delete(devices)
      .where(and(eq(devices.id, id), eq(devices.userId, dbUser.id)))
      .returning({ id: devices.id });
    if (!deleted) {
      res.status(404).json({ error: 'Device not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (err) {
    handleRouteError(res, err, 'Failed to remove device.');
  }
});

app.get('/api/devices/:id/integration', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid device ID.' });
      return;
    }
    const [device] = await db
      .select()
      .from(devices)
      .where(and(eq(devices.id, id), eq(devices.userId, dbUser.id)))
      .limit(1);
    if (!device) {
      res.status(404).json({ error: 'Device not found.' });
      return;
    }
    const appUrl = process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`;
    res.json({
      device: sanitizeDevice(device),
      integration: buildEsp32IntegrationSpec(appUrl, device.deviceUid),
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load integration specification.');
  }
});

// Readings history
app.get('/api/readings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const range = typeof req.query.range === 'string' ? req.query.range : '7d';
    const farmIdParam = req.query.farmId ? Number(req.query.farmId) : null;
    const fieldIdParam = req.query.fieldId ? Number(req.query.fieldId) : null;

    const hours = range === '24h' ? 24 : range === '30d' ? 24 * 30 : 24 * 7;
    const since = new Date(Date.now() - hours * 3600_000);

    const conditions = [eq(sensorReadings.userId, dbUser.id), gte(sensorReadings.recordedAt, since)];
    if (farmIdParam && Number.isInteger(farmIdParam)) {
      conditions.push(eq(sensorReadings.farmId, farmIdParam));
    }
    if (fieldIdParam && Number.isInteger(fieldIdParam)) {
      conditions.push(eq(sensorReadings.fieldId, fieldIdParam));
    }

    const rows = await db
      .select()
      .from(sensorReadings)
      .where(and(...conditions))
      .orderBy(asc(sensorReadings.recordedAt))
      .limit(600);

    res.json({ readings: rows });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load sensor readings.');
  }
});

// Generate a new simulated reading cycle for all user fields (explicitly marked 'simulated')
app.post('/api/simulate/tick', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const userFields = await db.select().from(fields).where(eq(fields.userId, dbUser.id));
    const userDevices = await db.select().from(devices).where(eq(devices.userId, dbUser.id));

    const newReadings: Array<typeof sensorReadings.$inferSelect> = [];
    for (const f of userFields) {
      const assignedDevice = userDevices.find(
        (d) => d.fieldId === f.id && d.isSimulated && d.status !== 'offline',
      );
      const [prev] = await db
        .select()
        .from(sensorReadings)
        .where(and(eq(sensorReadings.userId, dbUser.id), eq(sensorReadings.fieldId, f.id)))
        .orderBy(desc(sensorReadings.recordedAt))
        .limit(1);

      const jitter = (amp: number) => (Math.random() - 0.5) * 2 * amp;
      const baseTemp = prev?.airTempC ?? (f.targetTempMin + f.targetTempMax) / 2;
      const baseHum = prev?.humidityPct ?? (f.targetHumidityMin + f.targetHumidityMax) / 2;
      const baseMoist = prev?.soilMoisturePct ?? (f.targetMoistureMin + f.targetMoistureMax) / 2;
      const moistureDelta = f.pumpActive ? 2.4 : -0.6 + jitter(0.8);

      const nextReading = {
        userId: dbUser.id,
        farmId: f.farmId,
        fieldId: f.id,
        deviceId: assignedDevice?.id ?? null,
        recordedAt: new Date(),
        source: 'simulated',
        airTempC: Number(Math.max(5, Math.min(48, baseTemp + jitter(0.9))).toFixed(1)),
        humidityPct: Number(Math.max(20, Math.min(96, baseHum + jitter(2.5))).toFixed(1)),
        soilMoisturePct: Number(Math.max(12, Math.min(92, baseMoist + moistureDelta)).toFixed(1)),
        soilTempC: Number(Math.max(4, Math.min(40, (prev?.soilTempC ?? baseTemp - 2.5) + jitter(0.4))).toFixed(1)),
        soilPh: Number(Math.max(4.5, Math.min(8.5, (prev?.soilPh ?? 6.4) + jitter(0.06))).toFixed(2)),
        soilEcDsM: Number(Math.max(0.4, Math.min(5.0, (prev?.soilEcDsM ?? 1.8) + jitter(0.05))).toFixed(2)),
        lightLux: Math.round(Math.max(0, (prev?.lightLux ?? 31000) + jitter(3200))),
        rainfallMm: Math.random() > 0.9 ? Number((Math.random() * 2.5).toFixed(1)) : 0,
      };

      const [inserted] = await db.insert(sensorReadings).values(nextReading).returning();
      newReadings.push(inserted);

      if (assignedDevice) {
        await db
          .update(devices)
          .set({ lastSeenAt: new Date() })
          .where(eq(devices.id, assignedDevice.id));
      }

      if (f.pumpActive && f.tankLevelPct > 2) {
        await db
          .update(fields)
          .set({ tankLevelPct: Number(Math.max(0, f.tankLevelPct - 1.5).toFixed(1)) })
          .where(eq(fields.id, f.id));
      }
    }

    res.json({ generated: newReadings.length, readings: newReadings });
  } catch (err) {
    handleRouteError(res, err, 'Failed to simulate telemetry cycle.');
  }
});

// Irrigation controls & configuration
const irrigationControlSchema = z.object({
  fieldId: z.number().int().positive(),
  action: z.enum(['start', 'stop', 'emergency_stop']),
  durationMin: z.number().int().min(1).max(120).optional(),
  notes: z.string().max(300).optional(),
});

app.post('/api/irrigation/control', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const data = irrigationControlSchema.parse(req.body);

    const [field] = await db
      .select()
      .from(fields)
      .where(and(eq(fields.id, data.fieldId), eq(fields.userId, dbUser.id)))
      .limit(1);
    if (!field) {
      res.status(404).json({ error: 'Field not found.' });
      return;
    }

    const duration = Math.min(data.durationMin ?? 15, field.maxPumpMinutes);
    if (data.action === 'start' && field.tankLevelPct < 15) {
      res.status(400).json({
        error: 'Safety lockout: Water tank reserve is below 15%. Refill cistern before starting irrigation.',
      });
      return;
    }

    const [latest] = await db
      .select()
      .from(sensorReadings)
      .where(and(eq(sensorReadings.userId, dbUser.id), eq(sensorReadings.fieldId, field.id)))
      .orderBy(desc(sensorReadings.recordedAt))
      .limit(1);

    const moistureBefore = latest?.soilMoisturePct ?? field.targetMoistureMin;
    const isStart = data.action === 'start';
    const waterLiters = isStart ? Number((duration * 7.5).toFixed(1)) : 0;
    const nextTank = isStart
      ? Number(Math.max(0, field.tankLevelPct - duration * 0.18).toFixed(1))
      : field.tankLevelPct;

    const [updatedField] = await db
      .update(fields)
      .set({
        pumpActive: isStart,
        tankLevelPct: nextTank,
      })
      .where(eq(fields.id, field.id))
      .returning();

    const [event] = await db
      .insert(irrigationEvents)
      .values({
        userId: dbUser.id,
        farmId: field.farmId,
        fieldId: field.id,
        action: data.action,
        mode: data.action === 'emergency_stop' ? 'safety' : 'manual',
        durationMin: isStart ? duration : null,
        waterLiters,
        moistureBeforePct: moistureBefore,
        moistureAfterPct: isStart ? Number(Math.min(92, moistureBefore + duration * 0.35).toFixed(1)) : moistureBefore,
        isSimulated: true,
        triggeredBy: 'user',
        notes:
          data.notes ||
          (data.action === 'emergency_stop'
            ? 'Emergency shutdown activated by operator (simulated).'
            : isStart
              ? `Simulated manual run started (cap ${field.maxPumpMinutes} min).`
              : 'Manual stop issued by operator (simulated).'),
      })
      .returning();

    const command = buildDeviceCommandEnvelope({
      deviceUid: `SIM-PUMP-${field.id}`,
      protocol: 'MQTT',
      isSimulated: true,
      action:
        data.action === 'emergency_stop'
          ? 'EMERGENCY_STOP'
          : isStart
            ? 'PUMP_ON'
            : 'PUMP_OFF',
      durationMin: isStart ? duration : undefined,
    });

    res.json({ field: updatedField, event, command });
  } catch (err) {
    handleRouteError(res, err, 'Failed to issue irrigation command.');
  }
});

const irrigationConfigSchema = z.object({
  irrigationMode: z.enum(['manual', 'automatic', 'scheduled']).optional(),
  autoThresholdPct: z.number().min(10).max(90).optional(),
  maxPumpMinutes: z.number().int().min(5).max(180).optional(),
  scheduleEnabled: z.boolean().optional(),
  scheduleTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  scheduleDurationMin: z.number().int().min(5).max(120).optional(),
  tankLevelPct: z.number().min(0).max(100).optional(),
});

app.patch('/api/irrigation/config/:fieldId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const fieldId = parseId(req.params.fieldId);
    if (!fieldId) {
      res.status(400).json({ error: 'Invalid field ID.' });
      return;
    }
    const data = irrigationConfigSchema.parse(req.body);
    const [updated] = await db
      .update(fields)
      .set(data)
      .where(and(eq(fields.id, fieldId), eq(fields.userId, dbUser.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Field not found.' });
      return;
    }
    res.json({ field: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to save irrigation settings.');
  }
});

// Alerts status transitions
app.patch('/api/alerts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const alertId = parseId(req.params.id);
    if (!alertId) {
      res.status(400).json({ error: 'Invalid alert ID.' });
      return;
    }
    const body = z
      .object({ status: z.enum(['active', 'acknowledged', 'resolved']) })
      .parse(req.body);
    const [updated] = await db
      .update(alerts)
      .set({
        status: body.status,
        resolvedAt: body.status === 'resolved' ? new Date() : null,
      })
      .where(and(eq(alerts.id, alertId), eq(alerts.userId, dbUser.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    res.json({ alert: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update alert status.');
  }
});

// AI Farm Assistant routes
app.get('/api/ai/messages', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const messages = await db
      .select()
      .from(aiMessages)
      .where(eq(aiMessages.userId, dbUser.id))
      .orderBy(asc(aiMessages.createdAt))
      .limit(60);
    res.json({ messages });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load assistant history.');
  }
});

app.delete('/api/ai/messages', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    await db.delete(aiMessages).where(eq(aiMessages.userId, dbUser.id));
    res.json({ cleared: true });
  } catch (err) {
    handleRouteError(res, err, 'Failed to clear assistant history.');
  }
});

app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const { prompt, farmId } = z
      .object({
        prompt: z.string().trim().min(2).max(1500),
        farmId: z.number().int().positive().nullable().optional(),
      })
      .parse(req.body);

    const userFarms = await db.select().from(farms).where(eq(farms.userId, dbUser.id));
    const userFields = await db.select().from(fields).where(eq(fields.userId, dbUser.id));
    const userDevices = await db.select().from(devices).where(eq(devices.userId, dbUser.id));
    const activeAlerts = await db
      .select()
      .from(alerts)
      .where(and(eq(alerts.userId, dbUser.id), eq(alerts.status, 'active')))
      .limit(20);
    const recentReadings = await db
      .select()
      .from(sensorReadings)
      .where(eq(sensorReadings.userId, dbUser.id))
      .orderBy(desc(sensorReadings.recordedAt))
      .limit(80);

    const latestByField: Record<number, typeof sensorReadings.$inferSelect> = {};
    for (const r of recentReadings) {
      if (!latestByField[r.fieldId]) latestByField[r.fieldId] = r;
    }

    const filteredFields = farmId
      ? userFields.filter((f) => f.farmId === farmId)
      : userFields;

    const lines: string[] = [];
    for (const f of filteredFields) {
      const farm = userFarms.find((fm) => fm.id === f.farmId);
      const latest = latestByField[f.id];
      const fieldDevices = userDevices.filter((d) => d.fieldId === f.id);
      const deviceSummary = fieldDevices.length
        ? fieldDevices
            .map(
              (d) =>
                `${d.name} (${d.status}, ${d.isSimulated ? 'SIMULATED' : 'LIVE'}, batt ${d.batteryPct ?? 'unknown'}%)`,
            )
            .join('; ')
        : 'No sensors assigned';
      const readingStr = latest
        ? `Source=${latest.source}, RecordedAt=${latest.recordedAt.toISOString()}, AirTemp=${latest.airTempC}C, Humidity=${latest.humidityPct}%, SoilMoisture=${latest.soilMoisturePct}%, SoilTemp=${latest.soilTempC}C, pH=${latest.soilPh}, EC=${latest.soilEcDsM} dS/m, Light=${latest.lightLux} lux, Rainfall=${latest.rainfallMm} mm`
        : 'No sensor readings recorded yet (MISSING DATA)';

      lines.push(
        `Field: ${f.name} (Farm: ${farm?.name ?? 'Unknown'}) | Crop: ${f.cropType} (${f.growthStage}) | Targets: Moisture ${f.targetMoistureMin}-${f.targetMoistureMax}%, Temp ${f.targetTempMin}-${f.targetTempMax}C, Humidity ${f.targetHumidityMin}-${f.targetHumidityMax}%, pH ${f.targetPhMin}-${f.targetPhMax}, EC ${f.targetEcMin}-${f.targetEcMax} | Irrigation: ${f.irrigationMode}, Pump=${f.pumpActive ? 'ON' : 'OFF'}, Tank=${f.tankLevelPct}% | Devices: ${deviceSummary} | Latest Reading: ${readingStr}`,
      );
    }

    if (activeAlerts.length > 0) {
      lines.push(
        'Active Alerts:\n' +
          activeAlerts.map((a) => `- [${a.severity}] ${a.title}: ${a.message}`).join('\n'),
      );
    }

    const priorHistory = await db
      .select({ role: aiMessages.role, content: aiMessages.content })
      .from(aiMessages)
      .where(eq(aiMessages.userId, dbUser.id))
      .orderBy(asc(aiMessages.createdAt))
      .limit(16);

    const safeHistory = priorHistory.map((m) => ({
      role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: m.content,
    }));

    const reply = await askAgronomyAssistant({
      farmSummary: lines.join('\n\n') || 'No farms or sensors registered yet.',
      history: safeHistory,
      userPrompt: prompt,
    });

    const [savedUser] = await db
      .insert(aiMessages)
      .values({ userId: dbUser.id, farmId: farmId ?? null, role: 'user', content: prompt })
      .returning();

    const [savedAssistant] = await db
      .insert(aiMessages)
      .values({ userId: dbUser.id, farmId: farmId ?? null, role: 'assistant', content: reply })
      .returning();

    res.json({ userMessage: savedUser, assistantMessage: savedAssistant });
  } catch (err) {
    handleRouteError(res, err, 'Failed to generate AI agronomy response.');
  }
});

// Analytics & reports endpoint
app.get('/api/analytics', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveDbUser(req);
    const range = req.query.range === '30d' ? '30d' : '7d';
    const days = range === '30d' ? 30 : 7;
    const since = new Date(Date.now() - days * 86400_000);

    const userFarms = await db.select().from(farms).where(eq(farms.userId, dbUser.id));
    const userDevices = await db.select().from(devices).where(eq(devices.userId, dbUser.id));
    const readings = await db
      .select()
      .from(sensorReadings)
      .where(and(eq(sensorReadings.userId, dbUser.id), gte(sensorReadings.recordedAt, since)))
      .orderBy(asc(sensorReadings.recordedAt));
    const irrEvents = await db
      .select()
      .from(irrigationEvents)
      .where(and(eq(irrigationEvents.userId, dbUser.id), gte(irrigationEvents.createdAt, since)))
      .orderBy(asc(irrigationEvents.createdAt));

    // Daily aggregated averages
    const dailyMap = new Map<
      string,
      {
        date: string;
        tempSum: number;
        tempN: number;
        humSum: number;
        humN: number;
        moistSum: number;
        moistN: number;
        rainSum: number;
      }
    >();

    for (const r of readings) {
      const date = r.recordedAt.toISOString().slice(0, 10);
      const bucket = dailyMap.get(date) ?? {
        date,
        tempSum: 0,
        tempN: 0,
        humSum: 0,
        humN: 0,
        moistSum: 0,
        moistN: 0,
        rainSum: 0,
      };
      if (r.airTempC !== null) {
        bucket.tempSum += r.airTempC;
        bucket.tempN += 1;
      }
      if (r.humidityPct !== null) {
        bucket.humSum += r.humidityPct;
        bucket.humN += 1;
      }
      if (r.soilMoisturePct !== null) {
        bucket.moistSum += r.soilMoisturePct;
        bucket.moistN += 1;
      }
      if (r.rainfallMm !== null) {
        bucket.rainSum += r.rainfallMm;
      }
      dailyMap.set(date, bucket);
    }

    const dailyTrends = Array.from(dailyMap.values()).map((b) => ({
      date: b.date,
      avgTempC: b.tempN ? Number((b.tempSum / b.tempN).toFixed(1)) : null,
      avgHumidityPct: b.humN ? Number((b.humSum / b.humN).toFixed(1)) : null,
      avgMoisturePct: b.moistN ? Number((b.moistSum / b.moistN).toFixed(1)) : null,
      rainfallMm: Number(b.rainSum.toFixed(1)),
    }));

    // Farm-wise comparison
    const farmComparison = userFarms.map((farm) => {
      const fReadings = readings.filter((r) => r.farmId === farm.id);
      const fDevices = userDevices.filter((d) => d.farmId === farm.id);
      const fIrr = irrEvents.filter((e) => e.farmId === farm.id);
      const avg = (vals: Array<number | null>) => {
        const clean = vals.filter((v): v is number => v !== null);
        return clean.length
          ? Number((clean.reduce((a, b) => a + b, 0) / clean.length).toFixed(1))
          : 0;
      };
      const onlineCount = fDevices.filter((d) => d.status === 'online').length;
      const uptimePct = fDevices.length ? Math.round((onlineCount / fDevices.length) * 100) : 0;
      const totalWaterL = Number(
        fIrr.reduce((sum, e) => sum + (e.waterLiters ?? 0), 0).toFixed(0),
      );
      return {
        farmId: farm.id,
        farmName: farm.name,
        avgTempC: avg(fReadings.map((r) => r.airTempC)),
        avgMoisturePct: avg(fReadings.map((r) => r.soilMoisturePct)),
        avgHumidityPct: avg(fReadings.map((r) => r.humidityPct)),
        waterLiters: totalWaterL,
        deviceUptimePct: uptimePct,
        deviceCount: fDevices.length,
        readingCount: fReadings.length,
      };
    });

    res.json({ range, dailyTrends, farmComparison, totalIrrigationRuns: irrEvents.length });
  } catch (err) {
    handleRouteError(res, err, 'Failed to build analytics report.');
  }
});

// Vite dev middleware vs static production serving
async function start() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`AgriSphere server listening on http://0.0.0.0:${port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start AgriSphere server:', err);
  process.exit(1);
});
