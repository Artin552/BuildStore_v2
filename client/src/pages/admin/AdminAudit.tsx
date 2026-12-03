// Журнал действий админки: кто, когда и что сделал (модерация, блокировки, смена ролей).
// Сервер: GET /api/admin/audit?page=&limit= возвращает записи журнала
// и общее число в заголовке X-Total-Count. Тип записи — AuditEntry в api/types.ts.
import { ADMIN_PER_PAGE, fetchAudit } from '../../api/admin';
import EmptyState from '../../components/EmptyState';
import Pagination from '../../components/Pagination';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFetch } from '../../hooks/useFetch';
import { useClampPage, useListParams } from '../../hooks/useListParams';
import { formatDateTime } from '../../utils/format';

export default function AdminAudit() {
  useDocumentTitle('Журнал действий');
  const { page, setPage } = useListParams();

  const { state, reload } = useFetch((signal) => fetchAudit(page, signal), [page]);
  const totalPages = state.status === 'success' ? Math.ceil(state.data.total / ADMIN_PER_PAGE) : 0;
  useClampPage(page, totalPages, setPage);

  return (
    <>
      {state.status === 'loading' && <EmptyState title="Загружаем журнал…" />}
      {state.status === 'error' && (
        <EmptyState title="Не удалось загрузить журнал" description={state.message}>
          <button type="button" className="btn btn-secondary" onClick={reload}>
            Повторить
          </button>
        </EmptyState>
      )}
      {state.status === 'success' && state.data.total === 0 && <EmptyState title="Записей пока нет" />}
      {state.status === 'success' && state.data.total > 0 && (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Когда</th>
                  <th>Кто</th>
                  <th>Действие</th>
                  <th>Объект</th>
                  <th>Подробности</th>
                </tr>
              </thead>
              <tbody>
                {state.data.items.map((entry) => (
                  <tr key={entry.id}>
                    <td>{formatDateTime(entry.created_at)}</td>
                    <td>{entry.actor_email}</td>
                    <td>{entry.action}</td>
                    <td>
                      {entry.target_type} #{entry.target_id}
                    </td>
                    <td>{entry.details ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} onChange={setPage} />
        </>
      )}
    </>
  );
}