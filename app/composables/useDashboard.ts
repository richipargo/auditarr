import { ref } from 'vue';
import {
  acknowledgeMessage,
  acknowledgeMessages,
  deleteMessage,
  fetchDashboardStats,
  type DashboardRange,
  type DashboardStats,
} from '~/utils/api';

/**
 * Composable for managing dashboard event breakdown stats
 */
export function useDashboard(initialRange: DashboardRange = '7d') {
  const stats = ref<DashboardStats | null>(null);
  const range = ref<DashboardRange>(initialRange);
  const loading = ref(false);
  const error = ref<Error | null>(null);

  let latestRequestId = 0;

  async function loadStats(targetRange: DashboardRange = range.value) {
    const requestId = ++latestRequestId;
    loading.value = true;
    error.value = null;

    try {
      const data = await fetchDashboardStats(targetRange);
      if (requestId !== latestRequestId) return;
      stats.value = data;
    }
    catch (e) {
      if (requestId !== latestRequestId) return;
      error.value = e instanceof Error ? e : new Error('Failed to load dashboard stats');
      console.error('Error fetching dashboard stats:', e);
    }
    finally {
      if (requestId === latestRequestId) {
        loading.value = false;
      }
    }
  }

  function setRange(nextRange: DashboardRange) {
    range.value = nextRange;
    return loadStats(nextRange);
  }

  async function removeMessage(id: string) {
    await deleteMessage(id);
    await loadStats(range.value);
  }

  async function acknowledgeAlert(id: string, acknowledged = true) {
    const updated = await acknowledgeMessage(id, acknowledged);
    await loadStats(range.value);
    return updated;
  }

  async function acknowledgeAllAlerts(): Promise<number> {
    const result = await acknowledgeMessages({ minPriority: 4, acknowledged: true });
    await loadStats(range.value);
    return result.updatedCount;
  }

  return {
    stats,
    range,
    loading,
    error,
    loadStats,
    setRange,
    removeMessage,
    acknowledgeAlert,
    acknowledgeAllAlerts,
  };
}
