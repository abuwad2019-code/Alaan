import { db, auth } from './firebaseConfig';
import { 
  collection, 
  addDoc, 
  query, 
  where, 
  getDocs, 
  getCountFromServer,
  Timestamp,
  serverTimestamp,
  doc,
  setDoc,
  getDoc,
  increment
} from 'firebase/firestore';
import { getDeviceId } from '../utils/device';

export interface SessionStat {
  id?: string;
  timestamp: any;
  deviceId: string;
  type: 'host' | 'join';
}

class StatsService {
  private static instance: StatsService;

  public static getInstance(): StatsService {
    if (!StatsService.instance) {
      StatsService.instance = new StatsService();
    }
    return StatsService.instance;
  }

  /**
   * Records a new session start
   */
  async recordSession(type: 'host' | 'join') {
    try {
      // Also update aggregate counters for quick access
      const now = new Date();
      const dayId = now.toISOString().split('T')[0]; // YYYY-MM-DD
      const monthId = dayId.substring(0, 7); // YYYY-MM
      const yearId = dayId.substring(0, 4); // YYYY

      const dailyRef = doc(db, 'stats_aggregates', `day_${dayId}`);
      const monthlyRef = doc(db, 'stats_aggregates', `month_${monthId}`);
      const yearlyRef = doc(db, 'stats_aggregates', `year_${yearId}`);
      const totalRef = doc(db, 'stats_aggregates', 'total');

      const inc = { count: increment(1) };
      
      // We skip the individual document creation to save 1 write per session
      await Promise.all([
        setDoc(dailyRef, inc, { merge: true }),
        setDoc(monthlyRef, inc, { merge: true }),
        setDoc(yearlyRef, inc, { merge: true }),
        setDoc(totalRef, inc, { merge: true })
      ]);
    } catch (e) {
      console.error("StatsService: Failed to record session", e);
    }
  }

  /**
   * Gets total unique users (based on devices in 'users' collection)
   */
  async getTotalUsers(): Promise<number> {
    try {
      const totalRef = doc(db, 'stats_aggregates', 'total');
      const snap = await getDoc(totalRef);
      if (snap.exists()) return snap.data().count || 0;
      
      // Fallback to count if aggregate doesn't exist
      const coll = collection(db, 'users');
      const snapshot = await getCountFromServer(coll);
      return snapshot.data().count;
    } catch (e) {
      console.error("StatsService: Failed to get total users", e);
      return 0;
    }
  }

  /**
   * Gets active sessions for various periods
   */
  async getSessionStats() {
    const now = Date.now();
    
    const getCurrentActive = async () => {
      try {
        const sessionsRef = collection(db, 'sessions');
        // Active in last 15 mins
        const q = query(sessionsRef, where('lastActive', '>=', now - (15 * 60 * 1000)));
        const snap = await getCountFromServer(q);
        return snap.data().count;
      } catch (e) {
        console.error("StatsService: Failed to get current active sessions", e);
        return 0;
      }
    };

    const getActivePagers = async () => {
      try {
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('status', 'in', ['online', 'busy']));
        const snap = await getCountFromServer(q);
        return snap.data().count;
      } catch (e) {
        console.error("StatsService: Failed to get active pagers", e);
        return 0;
      }
    };

    const getAggregateCount = async (type: 'day' | 'month' | 'year', id: string) => {
      try {
        const ref = doc(db, 'stats_aggregates', `${type}_${id}`);
        const snap = await getDoc(ref);
        return snap.exists() ? snap.data().count || 0 : 0;
      } catch (e) {
        return 0;
      }
    };

    const today = new Date().toISOString().split('T')[0];
    const thisMonth = today.substring(0, 7);
    const thisYear = today.substring(0, 4);

    const [current, activePagers, daily, monthly, yearly] = await Promise.all([
      getCurrentActive(),
      getActivePagers(),
      getAggregateCount('day', today),
      getAggregateCount('month', thisMonth),
      getAggregateCount('year', thisYear),
    ]);

    return {
      current,
      activePagers,
      daily,
      weekly: daily, // Weekly is complex with aggregates, using daily as proxy or we can sum last 7 days
      monthly,
      yearly
    };
  }

  /**
   * Gets data for charts (e.g., last 7 days)
   */
  async getChartData() {
    const now = new Date();
    const promises = [];
    const dates: string[] = [];
    
    // Initialize last 7 days
    for (let i = 0; i < 7; i++) {
      const d = new Date(now.getTime() - (i * 24 * 60 * 60 * 1000));
      const dateStr = d.toISOString().split('T')[0];
      dates.push(dateStr);
      promises.push(getDoc(doc(db, 'stats_aggregates', `day_${dateStr}`)));
    }

    try {
      const snapshots = await Promise.all(promises);
      return snapshots.map((snap: any, i: number) => ({
        date: dates[i],
        count: snap.exists() ? snap.data().count || 0 : 0
      })).sort((a: any, b: any) => a.date.localeCompare(b.date));
    } catch (e) {
      console.error("StatsService: Failed to get chart data", e);
      return [];
    }
  }
}

export const statsService = StatsService.getInstance();
