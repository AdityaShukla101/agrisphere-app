import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  alerts,
  cropProfiles,
  devices,
  farms,
  fields,
  irrigationEvents,
  sensorReadings,
  users,
} from './schema.ts';
import { generateDeviceApiKey } from '../lib/iot-adapter.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length > 0) {
      const [updated] = await db
        .update(users)
        .set({
          email,
          displayName: existing[0].displayName || displayName || email.split('@')[0] || 'Grower',
        })
        .where(eq(users.uid, uid))
        .returning();
      return updated;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0] || 'Grower',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function ensureDemoDataForUser(userId: number) {
  try {
    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!userRow || userRow.demoSeeded) {
      return;
    }

    const existingFarms = await db
      .select({ id: farms.id })
      .from(farms)
      .where(eq(farms.userId, userId))
      .limit(1);

    if (existingFarms.length > 0) {
      await db.update(users).set({ demoSeeded: true }).where(eq(users.id, userId));
      return;
    }

    // 1. Seed crop profiles
    await db.insert(cropProfiles).values([
      {
        userId,
        cropName: 'Heirloom Tomato',
        category: 'Fruiting Vegetable',
        targetMoistureMin: 50,
        targetMoistureMax: 68,
        targetTempMin: 18,
        targetTempMax: 27,
        targetHumidityMin: 55,
        targetHumidityMax: 72,
        targetPhMin: 6.0,
        targetPhMax: 6.8,
        targetEcMin: 2.0,
        targetEcMax: 3.2,
        lightTargetLux: 42000,
        waterNeedsLitersPerDay: 240,
        notes: 'Keep moisture steady during fruit set to reduce blossom end rot risk.',
      },
      {
        userId,
        cropName: 'Butterhead Lettuce',
        category: 'Leafy Green',
        targetMoistureMin: 55,
        targetMoistureMax: 75,
        targetTempMin: 14,
        targetTempMax: 22,
        targetHumidityMin: 60,
        targetHumidityMax: 78,
        targetPhMin: 5.8,
        targetPhMax: 6.6,
        targetEcMin: 1.0,
        targetEcMax: 1.8,
        lightTargetLux: 26000,
        waterNeedsLitersPerDay: 140,
        notes: 'Sensitive to high afternoon heat and bolting above 25 C.',
      },
      {
        userId,
        cropName: 'Sweet Basil',
        category: 'Culinary Herb',
        targetMoistureMin: 48,
        targetMoistureMax: 66,
        targetTempMin: 20,
        targetTempMax: 29,
        targetHumidityMin: 50,
        targetHumidityMax: 70,
        targetPhMin: 6.0,
        targetPhMax: 7.0,
        targetEcMin: 1.2,
        targetEcMax: 2.0,
        lightTargetLux: 36000,
        waterNeedsLitersPerDay: 110,
        notes: 'Prefers warm roots and morning irrigation to prevent downy mildew.',
      },
      {
        userId,
        cropName: 'Bell Pepper',
        category: 'Fruiting Vegetable',
        targetMoistureMin: 46,
        targetMoistureMax: 64,
        targetTempMin: 20,
        targetTempMax: 28,
        targetHumidityMin: 55,
        targetHumidityMax: 70,
        targetPhMin: 6.0,
        targetPhMax: 6.8,
        targetEcMin: 1.8,
        targetEcMax: 2.6,
        lightTargetLux: 45000,
        waterNeedsLitersPerDay: 210,
        notes: 'Avoid standing moisture near crown; monitor EC closely during flowering.',
      },
      {
        userId,
        cropName: 'Hass Avocado',
        category: 'Orchard Tree',
        targetMoistureMin: 38,
        targetMoistureMax: 58,
        targetTempMin: 16,
        targetTempMax: 29,
        targetHumidityMin: 45,
        targetHumidityMax: 68,
        targetPhMin: 6.0,
        targetPhMax: 6.7,
        targetEcMin: 0.8,
        targetEcMax: 1.5,
        lightTargetLux: 52000,
        waterNeedsLitersPerDay: 380,
        notes: 'Deep, infrequent irrigation supports root oxygenation and salt leaching.',
      },
    ]);

    // 2. Seed farms
    const insertedFarms = await db
      .insert(farms)
      .values([
        {
          userId,
          name: 'Greenhaven Valley Greenhouse',
          location: 'Sonoma Valley, CA',
          totalAreaHa: 3.4,
          farmType: 'Greenhouse',
          imageUrl: '/src/assets/images/farm_valley_greenhouse_1797749468997.jpg',
          notes: 'Climate-controlled glasshouse complex running organic raised beds and precision drip lines.',
        },
        {
          userId,
          name: 'Oakridge Terrace Farm',
          location: 'Willamette Hills, OR',
          totalAreaHa: 12.8,
          farmType: 'Open Field',
          imageUrl: '/src/assets/images/farm_highland_orchard_1797749470797.jpg',
          notes: 'Terraced outdoor plots and windward ridge weather station serving seasonal produce.',
        },
      ])
      .returning();

    const valleyFarm = insertedFarms[0];
    const oakridgeFarm = insertedFarms[1];

    // 3. Seed fields
    const insertedFields = await db
      .insert(fields)
      .values([
        {
          farmId: valleyFarm.id,
          userId,
          name: 'Bay A — Tomatoes',
          areaHa: 1.2,
          soilType: 'Coco-Peat Loam',
          cropType: 'Heirloom Tomato',
          plantingDate: '2026-09-12',
          growthStage: 'Fruiting',
          targetMoistureMin: 50,
          targetMoistureMax: 68,
          targetTempMin: 18,
          targetTempMax: 27,
          targetHumidityMin: 55,
          targetHumidityMax: 72,
          targetPhMin: 6.0,
          targetPhMax: 6.8,
          targetEcMin: 2.0,
          targetEcMax: 3.2,
          irrigationMode: 'automatic',
          pumpActive: false,
          tankLevelPct: 76,
          maxPumpMinutes: 40,
          autoThresholdPct: 48,
          scheduleEnabled: true,
          scheduleTime: '06:30',
          scheduleDurationMin: 18,
        },
        {
          farmId: valleyFarm.id,
          userId,
          name: 'Bay B — Greens & Basil',
          areaHa: 0.9,
          soilType: 'Organic Silt Loam',
          cropType: 'Butterhead Lettuce',
          plantingDate: '2026-10-28',
          growthStage: 'Vegetative',
          targetMoistureMin: 55,
          targetMoistureMax: 75,
          targetTempMin: 14,
          targetTempMax: 22,
          targetHumidityMin: 60,
          targetHumidityMax: 78,
          targetPhMin: 5.8,
          targetPhMax: 6.6,
          targetEcMin: 1.0,
          targetEcMax: 1.8,
          irrigationMode: 'scheduled',
          pumpActive: false,
          tankLevelPct: 68,
          maxPumpMinutes: 30,
          autoThresholdPct: 54,
          scheduleEnabled: true,
          scheduleTime: '07:00',
          scheduleDurationMin: 12,
        },
        {
          farmId: oakridgeFarm.id,
          userId,
          name: 'North Terrace — Peppers',
          areaHa: 4.5,
          soilType: 'Clay Loam',
          cropType: 'Bell Pepper',
          plantingDate: '2026-08-19',
          growthStage: 'Flowering',
          targetMoistureMin: 46,
          targetMoistureMax: 64,
          targetTempMin: 20,
          targetTempMax: 28,
          targetHumidityMin: 55,
          targetHumidityMax: 70,
          targetPhMin: 6.0,
          targetPhMax: 6.8,
          targetEcMin: 1.8,
          targetEcMax: 2.6,
          irrigationMode: 'manual',
          pumpActive: false,
          tankLevelPct: 24,
          maxPumpMinutes: 50,
          autoThresholdPct: 44,
          scheduleEnabled: false,
          scheduleTime: '05:45',
          scheduleDurationMin: 25,
        },
        {
          farmId: oakridgeFarm.id,
          userId,
          name: 'South Slope — Orchard',
          areaHa: 8.3,
          soilType: 'Sandy Loam',
          cropType: 'Hass Avocado',
          plantingDate: '2025-03-04',
          growthStage: 'Mature Canopy',
          targetMoistureMin: 38,
          targetMoistureMax: 58,
          targetTempMin: 16,
          targetTempMax: 29,
          targetHumidityMin: 45,
          targetHumidityMax: 68,
          targetPhMin: 6.0,
          targetPhMax: 6.7,
          targetEcMin: 0.8,
          targetEcMax: 1.5,
          irrigationMode: 'automatic',
          pumpActive: false,
          tankLevelPct: 84,
          maxPumpMinutes: 60,
          autoThresholdPct: 38,
          scheduleEnabled: false,
          scheduleTime: '05:00',
          scheduleDurationMin: 30,
        },
      ])
      .returning();

    const now = Date.now();
    const uidSuffix = `${userId}`;
    const k = () => generateDeviceApiKey();
    const k1 = k();
    const k2 = k();
    const k3 = k();
    const k4 = k();
    const k5 = k();
    const k6 = k();

    // 4. Seed simulated ESP32 devices
    const insertedDevices = await db
      .insert(devices)
      .values([
        {
          userId,
          farmId: valleyFarm.id,
          fieldId: insertedFields[0].id,
          deviceUid: `ESP32-GH-${uidSuffix}-101`,
          name: 'Bay A Soil Probe Array',
          deviceType: 'Soil Node',
          hardwarePlatform: 'ESP32-WROOM-32',
          protocol: 'HTTP',
          firmwareVersion: '1.4.2',
          apiKeyPrefix: k1.prefix,
          apiKeyHash: k1.hash,
          isSimulated: true,
          status: 'online',
          batteryPct: 91,
          rssiDbm: -56,
          lastSeenAt: new Date(now - 2 * 60 * 1000),
          locationLabel: 'Greenhouse Bay A, Row 4',
        },
        {
          userId,
          farmId: valleyFarm.id,
          fieldId: insertedFields[0].id,
          deviceUid: `ESP32-GH-${uidSuffix}-102`,
          name: 'Valley Climate Hub',
          deviceType: 'Greenhouse Hub',
          hardwarePlatform: 'ESP32-S3',
          protocol: 'MQTT',
          firmwareVersion: '2.0.1',
          apiKeyPrefix: k2.prefix,
          apiKeyHash: k2.hash,
          isSimulated: true,
          status: 'online',
          batteryPct: 100,
          rssiDbm: -48,
          lastSeenAt: new Date(now - 1 * 60 * 1000),
          locationLabel: 'Central Roof Truss',
        },
        {
          userId,
          farmId: valleyFarm.id,
          fieldId: insertedFields[1].id,
          deviceUid: `ESP32-GH-${uidSuffix}-103`,
          name: 'Bay B Drip Controller',
          deviceType: 'Pump Controller',
          hardwarePlatform: 'ESP32-WROOM-32',
          protocol: 'MQTT',
          firmwareVersion: '1.4.0',
          apiKeyPrefix: k3.prefix,
          apiKeyHash: k3.hash,
          isSimulated: true,
          status: 'online',
          batteryPct: 100,
          rssiDbm: -61,
          lastSeenAt: new Date(now - 4 * 60 * 1000),
          locationLabel: 'Manifold Panel B',
        },
        {
          userId,
          farmId: oakridgeFarm.id,
          fieldId: insertedFields[2].id,
          deviceUid: `ESP32-OR-${uidSuffix}-201`,
          name: 'North Terrace Soil Node',
          deviceType: 'Soil Node',
          hardwarePlatform: 'ESP32-WROOM-32',
          protocol: 'HTTP',
          firmwareVersion: '1.3.9',
          apiKeyPrefix: k4.prefix,
          apiKeyHash: k4.hash,
          isSimulated: true,
          status: 'warning',
          batteryPct: 28,
          rssiDbm: -81,
          lastSeenAt: new Date(now - 19 * 60 * 1000),
          locationLabel: 'Terrace 2 East Valve',
        },
        {
          userId,
          farmId: oakridgeFarm.id,
          fieldId: insertedFields[3].id,
          deviceUid: `ESP32-OR-${uidSuffix}-202`,
          name: 'Ridge Weather Mast',
          deviceType: 'Weather Station',
          hardwarePlatform: 'ESP32-S3',
          protocol: 'HTTP',
          firmwareVersion: '2.0.1',
          apiKeyPrefix: k5.prefix,
          apiKeyHash: k5.hash,
          isSimulated: true,
          status: 'online',
          batteryPct: 84,
          rssiDbm: -68,
          lastSeenAt: new Date(now - 3 * 60 * 1000),
          locationLabel: 'Upper Ridge Crest',
        },
        {
          userId,
          farmId: oakridgeFarm.id,
          fieldId: insertedFields[2].id,
          deviceUid: `ESP32-OR-${uidSuffix}-203`,
          name: 'Cistern Level Sensor',
          deviceType: 'Pump Controller',
          hardwarePlatform: 'ESP32-C3',
          protocol: 'MQTT',
          firmwareVersion: '1.2.4',
          apiKeyPrefix: k6.prefix,
          apiKeyHash: k6.hash,
          isSimulated: true,
          status: 'offline',
          batteryPct: 12,
          rssiDbm: -94,
          lastSeenAt: new Date(now - 7 * 3600 * 1000),
          locationLabel: 'North Cistern Lid',
        },
      ])
      .returning();

    // 5. Seed 30 days of historical sensor readings (4 readings/day per field = 480 rows)
    const readingRows: Array<typeof sensorReadings.$inferInsert> = [];
    const fieldProfiles = [
      {
        field: insertedFields[0],
        deviceId: insertedDevices[0].id,
        baseTemp: 23.2,
        baseHum: 64,
        baseMoisture: 58,
        basePh: 6.35,
        baseEc: 2.35,
        baseLight: 34000,
        outdoor: false,
      },
      {
        field: insertedFields[1],
        deviceId: insertedDevices[2].id,
        baseTemp: 20.6,
        baseHum: 71,
        baseMoisture: 64,
        basePh: 6.18,
        baseEc: 1.42,
        baseLight: 26500,
        outdoor: false,
      },
      {
        field: insertedFields[2],
        deviceId: insertedDevices[3].id,
        baseTemp: 29.4,
        baseHum: 46,
        baseMoisture: 37.5, // Intentionally below min target (46%) for live alert demonstration
        basePh: 6.55,
        baseEc: 2.1,
        baseLight: 54000,
        outdoor: true,
      },
      {
        field: insertedFields[3],
        deviceId: insertedDevices[4].id,
        baseTemp: 22.8,
        baseHum: 58,
        baseMoisture: 49,
        basePh: 6.4,
        baseEc: 1.15,
        baseLight: 49000,
        outdoor: true,
      },
    ];

    for (let dayOffset = 29; dayOffset >= 0; dayOffset--) {
      for (const hour of [0, 6, 12, 18]) {
        const ts = new Date(now - dayOffset * 86400_000);
        ts.setUTCHours(hour, 0, 0, 0);
        if (ts.getTime() > now) continue;

        const diurnalTemp = hour === 12 ? 4.1 : hour === 18 ? 1.5 : hour === 6 ? -2.2 : -3.4;
        const diurnalHum = hour === 12 ? -9 : hour === 0 ? 8 : hour === 6 ? 5 : -2;
        const diurnalLight = hour === 12 ? 1.0 : hour === 18 ? 0.38 : hour === 6 ? 0.25 : 0.0;

        for (const p of fieldProfiles) {
          const seedHash = Math.sin(dayOffset * 3.1 + hour * 1.7 + p.field.id * 5.3);
          const wave = Math.cos(dayOffset * 0.45 + p.field.id);
          const driftMoisture = dayOffset < 3 && p.field.id === insertedFields[2].id ? -7.5 : 0;
          const rain = p.outdoor && (dayOffset === 6 || dayOffset === 14 || dayOffset === 22) && hour === 6
            ? Number((4.5 + Math.abs(seedHash) * 8.2).toFixed(1))
            : 0;

          const airTempC = Number((p.baseTemp + diurnalTemp + seedHash * 1.4 + wave * 0.8).toFixed(1));
          const humidityPct = Number(
            Math.max(25, Math.min(96, p.baseHum + diurnalHum - seedHash * 4.2)).toFixed(1),
          );
          const soilMoisturePct = Number(
            Math.max(
              18,
              Math.min(88, p.baseMoisture + wave * 5.2 + seedHash * 2.1 + driftMoisture + (rain > 0 ? 4.5 : 0)),
            ).toFixed(1),
          );
          const soilTempC = Number((p.baseTemp - 2.6 + diurnalTemp * 0.35 + wave * 0.5).toFixed(1));
          const soilPh = Number((p.basePh + seedHash * 0.14).toFixed(2));
          const soilEcDsM = Number(Math.max(0.5, p.baseEc + wave * 0.18 + seedHash * 0.08).toFixed(2));
          const lightLux = Math.round(
            Math.max(0, p.baseLight * diurnalLight * (0.9 + Math.abs(seedHash) * 0.18)),
          );

          readingRows.push({
            userId,
            farmId: p.field.farmId,
            fieldId: p.field.id,
            deviceId: p.deviceId,
            recordedAt: ts,
            source: 'simulated',
            airTempC,
            humidityPct,
            soilMoisturePct,
            soilTempC,
            soilPh,
            soilEcDsM,
            lightLux,
            rainfallMm: rain,
          });
        }
      }
    }

    await db.insert(sensorReadings).values(readingRows);

    // 6. Seed irrigation history
    await db.insert(irrigationEvents).values([
      {
        userId,
        farmId: valleyFarm.id,
        fieldId: insertedFields[0].id,
        action: 'scheduled_run',
        mode: 'scheduled',
        durationMin: 18,
        waterLiters: 145,
        moistureBeforePct: 49.5,
        moistureAfterPct: 61.2,
        isSimulated: true,
        triggeredBy: 'schedule',
        notes: 'Morning drip cycle completed within target window.',
        createdAt: new Date(now - 6 * 3600_000),
      },
      {
        userId,
        farmId: valleyFarm.id,
        fieldId: insertedFields[1].id,
        action: 'auto_trigger',
        mode: 'automatic',
        durationMin: 12,
        waterLiters: 88,
        moistureBeforePct: 53.2,
        moistureAfterPct: 66.8,
        isSimulated: true,
        triggeredBy: 'automation',
        notes: 'Moisture dipped below 54% threshold.',
        createdAt: new Date(now - 26 * 3600_000),
      },
      {
        userId,
        farmId: oakridgeFarm.id,
        fieldId: insertedFields[3].id,
        action: 'start',
        mode: 'manual',
        durationMin: 30,
        waterLiters: 310,
        moistureBeforePct: 39.4,
        moistureAfterPct: 51.0,
        isSimulated: true,
        triggeredBy: 'user',
        notes: 'Deep root soak across south slope blocks.',
        createdAt: new Date(now - 48 * 3600_000),
      },
      {
        userId,
        farmId: oakridgeFarm.id,
        fieldId: insertedFields[2].id,
        action: 'stop',
        mode: 'safety',
        durationMin: 8,
        waterLiters: 64,
        moistureBeforePct: 36.1,
        moistureAfterPct: 40.3,
        isSimulated: true,
        triggeredBy: 'safety_limit',
        notes: 'Stopped early due to low cistern level warning (24%).',
        createdAt: new Date(now - 72 * 3600_000),
      },
    ]);

    // 7. Seed alerts
    await db.insert(alerts).values([
      {
        userId,
        farmId: oakridgeFarm.id,
        fieldId: insertedFields[2].id,
        deviceId: insertedDevices[3].id,
        severity: 'critical',
        category: 'soil_moisture',
        title: 'Low soil moisture in North Terrace — Peppers',
        message: 'Simulated moisture reading is below the 46% configured minimum target for flowering bell peppers.',
        recommendedAction: 'Check cistern level first, verify drip emitter pressure, then schedule a controlled 20-minute cycle.',
        status: 'active',
        isSimulated: true,
        createdAt: new Date(now - 45 * 60_000),
      },
      {
        userId,
        farmId: oakridgeFarm.id,
        fieldId: insertedFields[2].id,
        deviceId: insertedDevices[5].id,
        severity: 'critical',
        category: 'device_offline',
        title: 'Cistern Level Sensor disconnected',
        message: 'No heartbeat received from ESP32-OR-203 in over 7 hours. Last reported battery was 12%.',
        recommendedAction: 'Inspect solar charger cable and battery pack on the north cistern lid; replace cell if voltage stays below 3.3V.',
        status: 'active',
        isSimulated: true,
        createdAt: new Date(now - 6 * 3600_000),
      },
      {
        userId,
        farmId: oakridgeFarm.id,
        fieldId: insertedFields[2].id,
        deviceId: null,
        severity: 'warning',
        category: 'water_tank',
        title: 'North Terrace water tank below 25%',
        message: 'Estimated remaining reserve is 24%. Automated irrigation should remain paused until refilled.',
        recommendedAction: 'Refill cistern reserve above 50% before re-enabling automatic pump schedules.',
        status: 'active',
        isSimulated: true,
        createdAt: new Date(now - 9 * 3600_000),
      },
      {
        userId,
        farmId: valleyFarm.id,
        fieldId: insertedFields[0].id,
        deviceId: insertedDevices[1].id,
        severity: 'warning',
        category: 'temperature',
        title: 'Afternoon canopy warmth approaching limit',
        message: 'Greenhouse Bay A peaked near 27.6 C around midday, slightly above the 27.0 C tomato target.',
        recommendedAction: 'Open ridge vents earlier between 11:30 and 15:00 or deploy 30% shade cloth.',
        status: 'acknowledged',
        isSimulated: true,
        createdAt: new Date(now - 18 * 3600_000),
      },
      {
        userId,
        farmId: valleyFarm.id,
        fieldId: insertedFields[1].id,
        deviceId: insertedDevices[2].id,
        severity: 'info',
        category: 'irrigation',
        title: 'Scheduled morning irrigation completed',
        message: 'Bay B — Greens & Basil received a simulated 12-minute drip run (88 L estimated).',
        recommendedAction: 'No action required. Monitor soil EC after next fertigation pass.',
        status: 'resolved',
        isSimulated: true,
        createdAt: new Date(now - 26 * 3600_000),
        resolvedAt: new Date(now - 25 * 3600_000),
      },
    ]);

    await db.update(users).set({ demoSeeded: true }).where(eq(users.id, userId));
  } catch (error) {
    console.error('Demo seed failed:', error);
    throw new Error('Failed to initialize demonstration data.', { cause: error });
  }
}
