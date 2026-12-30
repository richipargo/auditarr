import { ref } from 'vue';
import {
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

  return {
    stats,
    range,
    loading,
    error,
    loadStats,
    setRange,
    removeMessage,
  };
}
