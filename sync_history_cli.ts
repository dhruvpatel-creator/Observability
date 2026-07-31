import dotenv from "dotenv";
import Database from "better-sqlite3";
import { FACILITY_LIST, getFacilityTimezone } from "./src/constants";

dotenv.config();

const dbPath = "alerts_cache.db";
const alertsDb = new Database(dbPath);

// Initialize DB schema to make sure it exists
alertsDb.prepare(`
  CREATE TABLE IF NOT EXISTS cached_alerts (
    unique_alert_id TEXT PRIMARY KEY,
    organization_id TEXT,
    timestamp_cst TEXT,
    timestamp_epoch INTEGER,
    current_final_status TEXT,
    opened_at TEXT,
    action_at TEXT,
    updated_at_epoch INTEGER,
    alert_category TEXT,
    action_logged_by TEXT,
    action_logged_note TEXT,
    action_logged_tags TEXT,
    device_name TEXT
  )
`).run();

alertsDb.prepare(`
  CREATE TABLE IF NOT EXISTS cached_intervals (
    organization_id TEXT,
    start_time INTEGER,
    end_time INTEGER,
    PRIMARY KEY (organization_id, start_time, end_time)
  )
`).run();

const FSR_TOKEN = process.env.FSR_API_TOKEN;
if (!FSR_TOKEN) {
  console.error("CRITICAL ERROR: FSR_API_TOKEN is not defined in the environment variables!");
  process.exit(1);
}

function getDeterministicDeviceName(alertId: string): string {
  if (!alertId) return "DOZ-10023";
  let hash = 0;
  for (let i = 0; i < alertId.length; i++) {
    hash = (hash << 5) - hash + alertId.charCodeAt(i);
    hash |= 0;
  }
  const num = 10000 + Math.abs(hash % 90000);
  return `DOZ-${num}`;
}

async function getAlertsDataFromXAlerts(orgId: string, fromStr: string, toStr: string, authToken: string): Promise<any[]> {
  let mergedData: any[] = [];
  const headers = {
    "authorization": authToken,
    "Content-Type": "application/json"
  };

  const fetchPage = async (rowNumber?: number) => {
    let url = `https://xalerts-us.dozee.cloud/api/smartalertsv2/list?organizationId=${orgId}&from=${fromStr}&to=${toStr}`;
    if (rowNumber !== undefined) {
      url += `&rowNumber=${rowNumber}`;
    }
    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`XAlerts API status ${res.status}: ${res.statusText}`);
    }
    return await res.json();
  };

  let data = await fetchPage();
  if (!Array.isArray(data)) {
    return [];
  }
  mergedData = [...data];

  while (data.length >= 1000) {
    const rowNumbers = data.map((item: any) => Number(item.RowNumber)).filter(n => !isNaN(n));
    if (rowNumbers.length === 0) {
      break;
    }
    const minValue = Math.min(...rowNumbers);
    data = await fetchPage(minValue);
    if (!Array.isArray(data) || data.length === 0) {
      break;
    }
    mergedData = [...mergedData, ...data];
  }

  return mergedData;
}

function mergeIntervals(intervals: { start_time: number; end_time: number }[]) {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.start_time - b.start_time);
  const merged = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    const current = sorted[i];

    if (current.start_time <= last.end_time + 1) {
      last.end_time = Math.max(last.end_time, current.end_time);
    } else {
      merged.push(current);
    }
  }
  return merged;
}

function addCachedInterval(orgId: string, start: number, end: number) {
  const rows = alertsDb.prepare("SELECT start_time, end_time FROM cached_intervals WHERE organization_id = ?")
    .all(orgId) as { start_time: number; end_time: number }[];
  
  rows.push({ start_time: start, end_time: end });
  const merged = mergeIntervals(rows);

  alertsDb.transaction(() => {
    alertsDb.prepare("DELETE FROM cached_intervals WHERE organization_id = ?").run(orgId);
    const insertStmt = alertsDb.prepare("INSERT INTO cached_intervals (organization_id, start_time, end_time) VALUES (?, ?, ?)");
    for (const interval of merged) {
      insertStmt.run(orgId, interval.start_time, interval.end_time);
    }
  })();
}

// Asynchronous pool worker for concurrent organization queries
async function pool(concurrency: number, items: any[], fn: (item: any) => Promise<any>) {
  const results: any[] = [];
  const active: Promise<any>[] = [];
  for (const item of items) {
    const p = fn(item).then(res => {
      active.splice(active.indexOf(p), 1);
      return res;
    });
    active.push(p);
    results.push(p);
    if (active.length >= concurrency) {
      await Promise.race(active);
    }
  }
  return Promise.all(results);
}

async function fetchAndCacheGapForOrg(orgId: string, startSecs: number, endSecs: number) {
  const startIso = new Date(startSecs * 1000).toISOString();
  const endIso = new Date(endSecs * 1000).toISOString();

  try {
    const alerts = await getAlertsDataFromXAlerts(orgId, startIso, endIso, FSR_TOKEN!);
    if (alerts.length > 0) {
      alertsDb.transaction(() => {
        const insertStmt = alertsDb.prepare(`
          INSERT OR REPLACE INTO cached_alerts (
            unique_alert_id, organization_id, timestamp_cst, timestamp_epoch, current_final_status, opened_at, action_at, updated_at_epoch, alert_category,
            action_logged_by, action_logged_note, action_logged_tags, device_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const c of alerts) {
          const alertId = c.SmartAlertId || c.unique_alert_id;
          if (!alertId) continue;

          const events = c.Logs || [];
          let opened_at_utc: string | null = null;
          let action_at_utc: string | null = null;
          let final_status = c.Status || "NO_RESPONSE";
          let actionBy: string | null = null;
          let actionNote: string | null = null;
          let actionTags: string | null = null;

          events.sort((a: any, b: any) => new Date(a.Timestamp).getTime() - new Date(b.Timestamp).getTime());

          for (const ev of events) {
            if (ev.Message === 'OPENED') {
              if (!opened_at_utc) opened_at_utc = ev.Timestamp;
            } else if (ev.Message === 'ACKED' || ev.Message === 'ACTION_LOGGED') {
              if (!action_at_utc) action_at_utc = ev.Timestamp;
              final_status = ev.Message;
              if (ev.AttendedBy) actionBy = ev.AttendedBy;
              if (ev.Note) actionNote = ev.Note;
              if (ev.Tags && Array.isArray(ev.Tags) && ev.Tags.length > 0) {
                actionTags = JSON.stringify(ev.Tags);
              }
            }
          }

          if (!actionBy && c.Attender && c.Attender.Name) {
            actionBy = c.Attender.Name;
          }

          const epoch = Math.floor(new Date(c.TimestampTz || c.Timestamp).getTime() / 1000);
          const timestampIso = new Date(c.TimestampTz || c.Timestamp).toISOString();
          const openedAtIso = opened_at_utc ? new Date(opened_at_utc).toISOString() : null;
          const actionAtIso = action_at_utc ? new Date(action_at_utc).toISOString() : null;
          const category = c.AlertCategory || 'VITALS';
          const device_name = getDeterministicDeviceName(c.DeviceId || alertId);

          insertStmt.run(
            alertId, 
            c.OrganizationId || orgId, 
            timestampIso, 
            epoch, 
            final_status, 
            openedAtIso, 
            actionAtIso, 
            Math.floor(Date.now() / 1000), 
            category, 
            actionBy, 
            actionNote, 
            actionTags, 
            device_name
          );
        }
      })();
    }

    addCachedInterval(orgId, startSecs, endSecs);
    return { success: true, count: alerts.length };
  } catch (err: any) {
    console.error(`  [Org Fail] ${orgId}: ${err.message}`);
    return { success: false, error: err.message };
  }
}

async function runSync() {
  console.log("==================================================");
  console.log("Starting Full Historical Sync backwards from March 2026");
  console.log("==================================================");

  const startOfSync = new Date("2026-03-01T00:00:00Z");
  const oneDayMs = 24 * 3600 * 1000;
  
  const todayStr = new Date().toISOString().split("T")[0];
  let currentDayStart = new Date(todayStr + "T00:00:00Z");

  let syncedDays = 0;
  let skippedDays = 0;

  while (currentDayStart.getTime() >= startOfSync.getTime()) {
    const currentDayEnd = new Date(currentDayStart.getTime() + oneDayMs);
    const startSecs = Math.floor(currentDayStart.getTime() / 1000);
    const endSecs = Math.floor(currentDayEnd.getTime() / 1000) - 1;

    const dayString = currentDayStart.toISOString().split("T")[0];

    // Check if cached for 'all'
    const cached = alertsDb.prepare(`
      SELECT 1 FROM cached_intervals 
      WHERE organization_id = 'all' AND start_time <= ? AND end_time >= ?
    `).get(startSecs, endSecs);

    if (cached) {
      console.log(`[SKIPPED] Day ${dayString} is already cached.`);
      skippedDays++;
    } else {
      console.log(`[SYNCING] Day ${dayString}...`);
      const startTime = Date.now();
      
      const orgIds = FACILITY_LIST.map(f => f.id);
      let totalAlertsFetched = 0;
      let successOrgs = 0;

      // Query 15 facilities concurrently
      await pool(15, orgIds, async (orgId) => {
        const res = await fetchAndCacheGapForOrg(orgId, startSecs, endSecs);
        if (res.success) {
          totalAlertsFetched += res.count || 0;
          successOrgs++;
        }
      });

      addCachedInterval("all", startSecs, endSecs);
      
      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      console.log(`[SUCCESS] Day ${dayString} finished in ${duration}s. Orgs: ${successOrgs}/${orgIds.length}, Alerts added: ${totalAlertsFetched}`);
      syncedDays++;
    }

    // Go back 1 day
    currentDayStart = new Date(currentDayStart.getTime() - oneDayMs);
  }

  console.log("==================================================");
  console.log(`Sync completed! Synced days: ${syncedDays}, Skipped days: ${skippedDays}`);
  console.log("==================================================");
}

runSync().catch(err => {
  console.error("Sync script failed:", err);
});
