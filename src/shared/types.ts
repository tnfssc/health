export type UserProfile = {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  role: string;
  timezone: string;
  leaderboardVisible: boolean;
  age?: number;
  membershipStartDate?: string;
};

export type PairedDevice = {
  name: string;
  deviceType?: string;
  deviceVersion?: string;
  batteryLevel?: number;
  batteryStatus?: string;
  lastSyncTime?: string;
  features?: string[];
};

export type ConnectedSource = {
  id: string;
  provider: string;
  status: string;
  devices: PairedDevice[];
  lastSyncAt: number | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
  hasIngestToken?: boolean;
};

export type DailyMetric = {
  date: string;
  source: string;
  steps: number | null;
  distanceM: number | null;
  totalKcal: number | null;
  activeKcal: number | null;
  fatBurnMin: number | null;
  cardioMin: number | null;
  peakMin: number | null;
  hrAvg: number | null;
  hrMin: number | null;
  hrMax: number | null;
  restingHr: number | null;
  hrvMs: number | null;
  hrvDeepRmssd: number | null;
  hrvNonRemHr: number | null;
  spo2Avg: number | null;
  spo2Min: number | null;
  spo2Max: number | null;
  respRate: number | null;
  skinTempC: number | null;
  skinTempBaselineC: number | null;
  sleepMinutes: number | null;
  deepMinutes: number | null;
  remMinutes: number | null;
  lightMinutes: number | null;
  awakeMinutes: number | null;
};

export type SleepStage = {
  startTime: string;
  endTime: string;
  stage: "AWAKE" | "LIGHT" | "DEEP" | "REM" | string;
};

export type SleepSession = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  utcOffsetSec: number;
  sleepType: string | null;
  minutesAsleep: number | null;
  minutesAwake: number | null;
  minutesInBed: number | null;
  deepMinutes: number | null;
  remMinutes: number | null;
  lightMinutes: number | null;
  awakeMinutes: number | null;
  deviceName: string | null;
  stages: SleepStage[];
};

export type IntradayBucket = {
  date: string;
  bucketTime: string;
  minuteOfDay: number;
  hrAvg: number | null;
  hrMin: number | null;
  hrMax: number | null;
  steps: number | null;
  activeKcal: number | null;
};

export type Workout = {
  id: string;
  externalId: string;
  date: string;
  startTime: string;
  endTime: string;
  durationSec: number | null;
  exerciseType: string;
  displayName: string | null;
  caloriesKcal: number | null;
  distanceM: number | null;
  steps: number | null;
  hrAvg: number | null;
  hrMax: number | null;
  hasGps: boolean;
  deviceName: string | null;
};

export type BodyMeasurement = {
  id: string;
  kind: "weight" | "height" | "body_fat" | string;
  measuredAt: string;
  date: string;
  value: number;
  unit: string;
};

export type DayDetailResponse = {
  date: string;
  prevDate: string;
  nextDate: string;
  metric: DailyMetric | null;
  baselines: {
    restingHr30d: number | null;
    hrv30d: number | null;
    steps30d: number | null;
    sleep30d: number | null;
    spo230d: number | null;
    respRate30d: number | null;
  };
  sleepSessions: SleepSession[];
  intraday: IntradayBucket[];
  workouts: Workout[];
  availableDates: string[];
};

export type OverviewResponse = {
  user: UserProfile;
  sources: ConnectedSource[];
  latestDate: string | null;
  today: DailyMetric | null;
  recentDays: DailyMetric[];
  latestSleep: SleepSession | null;
  recentWorkouts: Workout[];
  latestBody: {
    weightKg: BodyMeasurement | null;
    heightCm: BodyMeasurement | null;
  };
  totals: {
    daysTracked: number;
    workoutsTracked: number;
    sleepNights: number;
  };
};

export type ApiKeySummary = {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt: number | null;
  createdAt: number;
};

export type OAuthSessionSummary = {
  clientId: string;
  clientName: string | null;
  createdAt: number;
  expiresAt: number;
};

export type LeaderboardEntry = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  isMe: boolean;
  stepsTotal: number;
  stepsAvg: number | null;
  sleepAvgMin: number | null;
  activeMinutesTotal: number;
  workoutsCount: number;
  daysActive: number;
  streakDays: number;
};

export type LeaderboardResponse = {
  days: number;
  fromDate: string;
  toDate: string;
  myVisible: boolean;
  totalMembers: number;
  entries: LeaderboardEntry[];
};
