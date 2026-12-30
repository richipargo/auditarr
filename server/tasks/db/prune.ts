import { consola } from 'consola';
import { pruneMessages } from '../../utils/retention';

export default defineTask({
  meta: {
    name: 'db:prune',
    description: 'Prune old messages based on retentionDays and maxMessages settings',
  },
  async run() {
    const result = await pruneMessages();
    if (result.totalDeleted > 0) {
      consola.info(
        `[AuditArr] Pruned ${result.totalDeleted} messages (age: ${result.deletedByAge}, count: ${result.deletedByCount})`,
      );
    }
    return { result };
  },
});
