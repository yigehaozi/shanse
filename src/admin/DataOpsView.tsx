import { useEffect, useRef, useState } from 'react'
import { toast } from '../components/SwissToast'
import { DownloadIcon } from '../components/SwissIcons'
import { adminApi, formatAdminTime, formatAuditAction, type AuditLogItem } from './adminApi'
import { formatAuditTargetType, formatImportAction, useAdminI18n } from './adminI18n'
import { AdminSubTabs } from './AdminSubTabs'

interface DataOpsViewProps {
  section?: 'backup' | 'audit'
  activeSubTab?: 'backup' | 'audit'
  onSubTabChange?: (next: 'backup' | 'audit') => void
}

export function DataOpsView({ section = 'backup', activeSubTab, onSubTabChange }: DataOpsViewProps) {
  const { language } = useAdminI18n()
  const [subTab, setSubTab] = useState<'backup' | 'audit'>(activeSubTab ?? section)
  const [logs, setLogs] = useState<AuditLogItem[]>([])
  const [logQuery, setLogQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [overwrite, setOverwrite] = useState(false)
  const [importResults, setImportResults] = useState<
    Array<{ filename: string; slug: string; title: string; action: string }> | null
  >(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setSubTab(activeSubTab ?? section)
  }, [activeSubTab, section])

  function switchTab(next: 'backup' | 'audit') {
    setSubTab(next)
    onSubTabChange?.(next)
  }

  useEffect(() => {
    if (subTab !== 'audit') return
    const qs = new URLSearchParams({ limit: '40', offset: String(offset), q: logQuery })
    void adminApi<{ logs: AuditLogItem[]; hasMore: boolean }>(`/audit-logs?${qs}`)
      .then(r => {
        setLogs(prev => (offset === 0 ? r.logs : [...prev, ...r.logs]))
        setHasMore(r.hasMore)
      })
      .catch(() => toast.error('无法加载操作审计日志'))
  }, [subTab, logQuery, offset])

  async function runImport(dryRun: boolean) {
    if (!selectedFile) return
    setBusy(true)
    try {
      const form = new FormData()
      form.append('file', selectedFile)
      const qs = new URLSearchParams({ dryRun: dryRun ? '1' : '0', overwrite: overwrite ? '1' : '0' })
      const res = await adminApi<{ dryRun: boolean; results: typeof importResults }>(
        `/import/markdown?${qs}`,
        { method: 'POST', body: form },
      )
      setImportResults(res.results || [])
      if (dryRun) {
        toast.info(`预览完成（${(res.results || []).length} 项），核对无误后可点击「确认正式导入」`)
      } else {
        toast.success(`成功导入 ${(res.results || []).length} 篇 Markdown`)
      }
    } catch {
      toast.error('导入失败，请确认文件为有效的 .md 或 .zip 压缩包')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <AdminSubTabs
        ariaLabel="数据与审计子视图"
        active={subTab}
        onChange={switchTab}
        items={[
          { id: 'backup', label: '导入导出与热备份' },
          { id: 'audit', label: '操作审计日志' },
        ]}
      />

      {subTab === 'audit' ? (
        <section className="ac-panel">
          <div className="ac-panel-head">
            <h2>后台操作审计日志</h2>
            <input
              type="search"
              className="ac-input"
              style={{ width: 260 }}
              placeholder="筛选操作人 / 动作 / 目标…"
              value={logQuery}
              onChange={e => {
                setLogQuery(e.target.value)
                setOffset(0)
              }}
            />
          </div>
          <div className="ac-table-wrap">
            <table className="ac-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>操作人</th>
                  <th>动作</th>
                  <th>目标</th>
                  <th>详情 / IP</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ color: 'var(--muted)' }}>
                      暂无匹配的审计记录。
                    </td>
                  </tr>
                )}
                {logs.map(log => {
                  const detailKeys = Object.keys(log.detail || {})
                  return (
                    <tr key={log.id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
                        {formatAdminTime(log.createdAt)}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{log.username}</td>
                      <td>
                        <span className="ac-badge ac-badge-muted" title={log.action}>
                          {formatAuditAction(log.action, language)}
                        </span>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }} title={log.targetType}>
                        {formatAuditTargetType(log.targetType, language)}
                        {log.targetId ? ` · ${log.targetId.slice(0, 8)}` : ''}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                        {detailKeys.length > 0 ? JSON.stringify(log.detail) : log.ip || '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {hasMore && (
            <div>
              <button type="button" className="ac-btn" onClick={() => setOffset(logs.length)}>
                加载更多
              </button>
            </div>
          )}
        </section>
      ) : (
        <div className="ac-form-grid">
          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2>数据导出与 SQLite 一致性热备份</h2>
            </div>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--muted)', lineHeight: 1.65 }}>
              一键打包全部文章与独立页面的 Markdown（含标准 YAML Frontmatter），或通过 SQLite 原生{' '}
              <code>VACUUM INTO</code> 生成无 WAL 锁冲突的单文件热备份。
            </p>
            <div className="ac-actions">
              <a className="ac-btn ac-btn-primary" href="/api/admin/export/markdown" download>
                <DownloadIcon size={12} /> <span>导出 Markdown (.zip)</span>
              </a>
              <a className="ac-btn" href="/api/admin/backup/sqlite" download>
                <DownloadIcon size={12} /> <span>下载 SQLite 热备份 (.sqlite)</span>
              </a>
            </div>
          </section>

          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2>Markdown 批量导入</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="ac-actions">
                <button type="button" className="ac-btn" onClick={() => fileRef.current?.click()}>
                  选择 .md 或 .zip 文件
                </button>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--muted)' }}>
                  {selectedFile ? selectedFile.name : '未选择文件'}
                </span>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".md,.zip"
                  hidden
                  onChange={e => {
                    setSelectedFile(e.target.files?.[0] || null)
                    setImportResults(null)
                  }}
                />
              </div>

              <label className="ac-toggle-row">
                <input type="checkbox" checked={overwrite} onChange={e => setOverwrite(e.target.checked)} />
                <span>遇到同 Slug 文章时覆盖更新（默认跳过）</span>
              </label>

              <div className="ac-actions">
                <button type="button" className="ac-btn" disabled={!selectedFile || busy} onClick={() => void runImport(true)}>
                  先预演预览
                </button>
                <button
                  type="button"
                  className="ac-btn ac-btn-primary"
                  disabled={!selectedFile || busy}
                  onClick={() => void runImport(false)}
                >
                  确认正式导入
                </button>
              </div>

              {importResults && (
                <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--radius-control)', padding: 8, fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}>
                  {importResults.map((r, i) => (
                    <div key={i}>
                      [{formatImportAction(r.action, language)}] {r.slug} — {r.title}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
