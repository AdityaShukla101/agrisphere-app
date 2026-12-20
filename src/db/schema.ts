import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default('Grower'),
  role: text('role').default('owner').notNull(),
  unitTemp: text('unit_temp').default('C').notNull(),
  timezone: text('timezone').default('UTC').notNull(),
  notificationsEmail: boolean('notifications_email').default(true).notNull(),
  notificationsAlerts: boolean('notifications_alerts').default(true).notNull(),
  autoRefreshSec: integer('auto_refresh_sec').default(60).notNull(),
  demoSeeded: boolean('demo_seeded').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const farms = pgTable('farms', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  location: text('location').notNull(),
  totalAreaHa: real('total_area_ha').notNull(),
  farmType: text('farm_type').notNull(),
  imageUrl: text('image_url'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const fields = pgTable('fields', {
  id: serial('id').primaryKey(),
  farmId: integer('farm_id')
    .references(() => farms.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  areaHa: real('area_ha').notNull(),
  soilType: text('soil_type').default('Loam').notNull(),
  cropType: text('crop_type').notNull(),
  plantingDate: text('planting_date'),
  growthStage: text('growth_stage').default('Vegetative').notNull(),
  targetMoistureMin: real('target_moisture_min').default(45).notNull(),
  targetMoistureMax: real('target_moisture_max').default(70).notNull(),
  targetTempMin: real('target_temp_min').default(18).notNull(),
  targetTempMax: real('target_temp_max').default(28).notNull(),
  targetHumidityMin: real('target_humidity_min').default(55).notNull(),
  targetHumidityMax: real('target_humidity_max').default(75).notNull(),
  targetPhMin: real('target_ph_min').default(6.0).notNull(),
  targetPhMax: real('target_ph_max').default(7.0).notNull(),
  targetEcMin: real('target_ec_min').default(1.2).notNull(),
  targetEcMax: real('target_ec_max').default(2.4).notNull(),
  irrigationMode: text('irrigation_mode').default('manual').notNull(),
  pumpActive: boolean('pump_active').default(false).notNull(),
  tankLevelPct: real('tank_level_pct').default(78).notNull(),
  maxPumpMinutes: integer('max_pump_minutes').default(45).notNull(),
  autoThresholdPct: real('auto_threshold_pct').default(42).notNull(),
  scheduleEnabled: boolean('schedule_enabled').default(false).notNull(),
  scheduleTime: text('schedule_time').default('06:30').notNull(),
  scheduleDurationMin: integer('schedule_duration_min').default(15).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cropProfiles = pgTable('crop_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  cropName: text('crop_name').notNull(),
  category: text('category').notNull(),
  targetMoistureMin: real('target_moisture_min').notNull(),
  targetMoistureMax: real('target_moisture_max').notNull(),
  targetTempMin: real('target_temp_min').notNull(),
  targetTempMax: real('target_temp_max').notNull(),
  targetHumidityMin: real('target_humidity_min').notNull(),
  targetHumidityMax: real('target_humidity_max').notNull(),
  targetPhMin: real('target_ph_min').notNull(),
  targetPhMax: real('target_ph_max').notNull(),
  targetEcMin: real('target_ec_min').notNull(),
  targetEcMax: real('target_ec_max').notNull(),
  lightTargetLux: real('light_target_lux').default(35000).notNull(),
  waterNeedsLitersPerDay: real('water_needs_liters_per_day').default(180).notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const devices = pgTable('devices', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  farmId: integer('farm_id')
    .references(() => farms.id, { onDelete: 'cascade' })
    .notNull(),
  fieldId: integer('field_id').references(() => fields.id, { onDelete: 'set null' }),
  deviceUid: text('device_uid').notNull().unique(),
  name: text('name').notNull(),
  deviceType: text('device_type').notNull(),
  hardwarePlatform: text('hardware_platform').default('ESP32-WROOM-32').notNull(),
  protocol: text('protocol').default('HTTP').notNull(),
  firmwareVersion: text('firmware_version').default('1.4.2').notNull(),
  apiKeyPrefix: text('api_key_prefix').notNull(),
  apiKeyHash: text('api_key_hash').notNull(),
  isSimulated: boolean('is_simulated').default(true).notNull(),
  status: text('status').default('online').notNull(),
  batteryPct: real('battery_pct').default(88),
  rssiDbm: integer('rssi_dbm').default(-62),
  lastSeenAt: timestamp('last_seen_at').defaultNow(),
  locationLabel: text('location_label').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sensorReadings = pgTable('sensor_readings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  farmId: integer('farm_id')
    .references(() => farms.id, { onDelete: 'cascade' })
    .notNull(),
  fieldId: integer('field_id')
    .references(() => fields.id, { onDelete: 'cascade' })
    .notNull(),
  deviceId: integer('device_id').references(() => devices.id, { onDelete: 'set null' }),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  source: text('source').default('simulated').notNull(),
  airTempC: real('air_temp_c'),
  humidityPct: real('humidity_pct'),
  soilMoisturePct: real('soil_moisture_pct'),
  soilTempC: real('soil_temp_c'),
  soilPh: real('soil_ph'),
  soilEcDsM: real('soil_ec_ds_m'),
  lightLux: real('light_lux'),
  rainfallMm: real('rainfall_mm'),
});

export const irrigationEvents = pgTable('irrigation_events', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  farmId: integer('farm_id')
    .references(() => farms.id, { onDelete: 'cascade' })
    .notNull(),
  fieldId: integer('field_id')
    .references(() => fields.id, { onDelete: 'cascade' })
    .notNull(),
  action: text('action').notNull(),
  mode: text('mode').notNull(),
  durationMin: integer('duration_min'),
  waterLiters: real('water_liters'),
  moistureBeforePct: real('moisture_before_pct'),
  moistureAfterPct: real('moisture_after_pct'),
  isSimulated: boolean('is_simulated').default(true).notNull(),
  triggeredBy: text('triggered_by').default('user').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const alerts = pgTable('alerts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  farmId: integer('farm_id')
    .references(() => farms.id, { onDelete: 'cascade' })
    .notNull(),
  fieldId: integer('field_id').references(() => fields.id, { onDelete: 'set null' }),
  deviceId: integer('device_id').references(() => devices.id, { onDelete: 'set null' }),
  severity: text('severity').notNull(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  recommendedAction: text('recommended_action').notNull(),
  status: text('status').default('active').notNull(),
  isSimulated: boolean('is_simulated').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  resolvedAt: timestamp('resolved_at'),
});

export const aiMessages = pgTable('ai_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  farmId: integer('farm_id').references(() => farms.id, { onDelete: 'set null' }),
  role: text('role').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
