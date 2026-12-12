import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import type { SigilKind } from '../utils/constants'
import { DomainSigil3D } from '../components/DomainSigil3D'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { ArrowUpRightIcon } from '../components/SwissIcons'
import {
  adminApi,
  canRole,
  formatAdminTime,
  type AdminDomainInquiry,
  type AdminDomainItem,
  type AdminUser,
} from './adminApi'
import { AdminModal, ConfirmDialog } from './AdminModal'
import { AdminSubTabs } from './AdminSubTabs'

interface DomainsAdminViewProps {
  user: AdminUser
  activeSubTab?: 'domains' | 'inquiries'
  onSubTabChange?: (next: 'domains' | 'inquiries') => void
  onCountsChanged?: () => void
}

const SIGIL_OPTIONS: Array<{ value: SigilKind; label: string }> = [
  { value: 'torus-link', label: '01 · Torus-Link（莫比乌斯双环）' },
  { value: 'singularity', label: '02 · Singularity（单极引力核）' },
  { value: 'lattice', label: '03 · Lattice（空间晶格）' },
  { value: 'icosahedron', label: '04 · Icosahedron（二十面棱体）' },
  { value: 'star-prism', label: '05 · Star-Prism（星芒棱镜）' },
  { value: 'helix', label: '06 · Helix（双螺旋结构）' },
  { value: 'gyro-rings', label: '07 · Gyro-Rings（陀螺仪多环）' },
  { value: 'torus-knot', label: '08 · Torus-Knot（三叶环面结）' },
  { value: 'crystal', label: '09 · Crystal（八面晶体）' },
]

const EMPTY_FORM = {
  id: '',
  domain: '',
  href: '',
  sigil: 'torus-link' as SigilKind,
  tierStatus: 'inquire' as 'active' | 'vault' | 'inquire',
  tagZh: '',
  tagEn: '',
  noteZh: '',
  noteEn: '',
  registryInfo: '',
  priceHint: '',
  allowInquiry: true,
  sortOrder: 10,
  enabled: true,
}

export function DomainsAdminView({
  user,
  activeSubTab = 'domains',
  onSubTabChange,
  onCountsChanged,
}: DomainsAdminViewProps) {
  const canManage = canRole(user, ['admin'])
  const [subTab, setSubTab] = useState<'domains' | 'inquiries'>(activeSubTab)

  useEffect(() => {
    setSubTab(activeSubTab)
  }, [activeSubTab])

  function switchTab(next: 'domains' | 'inquiries') {
    setSubTab(next)
    onSubTabChange?.(next)
  }

  const [domains, setDomains] = useState<AdminDomainItem[]>([])
  const [inquiries, setInquiries] = useState<AdminDomainInquiry[]>([])
  const [inqStatus, setInqStatus] = useState<'all' | 'pending' | 'contacted' | 'archived'>('all')
  const [inqCounts, setInqCounts] = useState({ pending: 0, contacted: 0, archived: 0, total: 0 })
  const [loading, setLoading] = useState(true)
  const [rev, setRev] = useState(0)

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleteDomain, setDeleteDomain] = useState<AdminDomainItem | null>(null)
  const [deleteInquiry, setDeleteInquiry] = useState<AdminDomainInquiry | null>(null)

  useEffect(() => {
    setLoading(true)
    Promise.all([
      adminApi<{ domains: AdminDomainItem[] }>('/domains'),
      adminApi<{ inquiries: AdminDomainInquiry[]; counts: typeof inqCounts }>(
        `/domain-inquiries?status=${inqStatus}`,
      ),
    ])
      .then(([dRes, iRes]) => {
        setDomains(dRes.domains)
        setInquiries(iRes.inquiries)
        setInqCounts(iRes.counts)
      })
      .catch(() => toast.error('加载域名藏品数据失败'))
      .finally(() => setLoading(false))
  }, [inqStatus, rev])

  function openCreate() {
    setForm({ ...EMPTY_FORM, sortOrder: domains.length + 1 })
    setModalOpen(true)
  }

  function openEdit(item: AdminDomainItem) {
    setForm({
      id: item.id,
      domain: item.domain,
      href: item.href,
      sigil: (item.sigil as SigilKind) || 'torus-link',
      tierStatus: item.tierStatus,
      tagZh: item.tagZh,
      tagEn: item.tagEn,
      noteZh: item.noteZh,
      noteEn: item.noteEn,
      registryInfo: item.registryInfo,
      priceHint: item.priceHint,
      allowInquiry: item.allowInquiry,
      sortOrder: item.sortOrder,
      enabled: item.enabled,
    })
    setModalOpen(true)
  }

  async function saveDomain(e: FormEvent) {
    e.preventDefault()
    if (!form.domain.trim()) return
    setSaving(true)
    try {
      const payload = {
        domain: form.domain.trim(),
        ...(form.href.trim() ? { href: form.href.trim() } : {}),
        sigil: form.sigil,
        tierStatus: form.tierStatus,
        tagZh: form.tagZh.trim(),
        tagEn: form.tagEn.trim(),
        noteZh: form.noteZh.trim(),
        noteEn: form.noteEn.trim(),
        registryInfo: form.registryInfo.trim(),
        priceHint: form.priceHint.trim(),
        allowInquiry: form.allowInquiry,
        sortOrder: Number(form.sortOrder) || 10,
        enabled: form.enabled,
      }
      if (form.id) {
        await adminApi(`/domains/${encodeURIComponent(form.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        toast.success(`已更新藏品 ${payload.domain.toUpperCase()}`)
      } else {
        await adminApi('/domains', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        toast.success(`已收录新域名藏品 ${payload.domain.toUpperCase()}`)
      }
      setModalOpen(false)
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function patchInquiryStatus(id: string, status: 'pending' | 'contacted' | 'archived') {
    try {
      await adminApi(`/domain-inquiries/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setRev(r => r + 1)
      onCountsChanged?.()
      toast.success('询价单状态已更新')
    } catch {
      toast.error('更新状态失败')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <AdminSubTabs
        ariaLabel="域名藏品子视图"
        active={subTab}
        onChange={switchTab}
        items={[
          { id: 'domains', label: '域名藏品陈列室', badge: domains.length, badgeTone: 'muted' },
          { id: 'inquiries', label: '买家合作与询价单', badge: inqCounts.pending },
        ]}
        rightSlot={
          <>
            <a className="ac-btn" href="/domains" target="_blank" rel="noreferrer">
              <span>预览前台 /domains</span> <ArrowUpRightIcon size={12} />
            </a>
            {canManage && subTab === 'domains' && (
              <button type="button" className="ac-btn ac-btn-primary" onClick={openCreate}>
                + 新增域名藏品
              </button>
            )}
          </>
        }
      />

      <section className="ac-panel">
        <div className="ac-panel-head">
          <h2>{subTab === 'domains' ? `域名藏品陈列室 (${domains.length})` : `买家合作与询价单 (${inqCounts.total})`}</h2>
        </div>

        {subTab === 'domains' ? (
          <div className="ac-table-wrap">
            <table className="ac-table">
              <thead>
                <tr>
                  <th>排序</th>
                  <th>域名 / 链接</th>
                  <th>状态铭牌</th>
                  <th>定位标签 & 释义</th>
                  <th>3D 雕塑</th>
                  <th>询价</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {!loading && domains.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ color: 'var(--muted)' }}>
                      暂无域名藏品。
                    </td>
                  </tr>
                )}
                {domains.map(item => (
                  <tr key={item.id} style={item.enabled ? undefined : { opacity: 0.55 }}>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{item.sortOrder}</td>
                    <td>
                      <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.92rem' }}>{item.domain}</strong>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)' }}>
                        {item.href}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`ac-badge${
                          item.tierStatus === 'active' || item.tierStatus === 'inquire'
                            ? ' ac-badge-accent'
                            : ' ac-badge-muted'
                        }`}
                      >
                        {item.tierStatus === 'active'
                          ? '主站服役'
                          : item.tierStatus === 'inquire'
                            ? '开放询价'
                            : '馆藏非卖'}
                      </span>
                      {!item.enabled && (
                        <span className="ac-badge ac-badge-muted" style={{ marginLeft: 4 }}>
                          已隐藏
                        </span>
                      )}
                    </td>
                    <td style={{ maxWidth: 320 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{item.tagZh || item.tagEn || '—'}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{item.noteZh || item.noteEn}</div>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }}>{item.sigil}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
                      {item.tierStatus === 'vault' ? '非卖关闭' : item.allowInquiry ? '允许' : '关闭'}
                      {item.inquiryCount > 0 ? ` (${item.inquiryCount})` : ''}
                    </td>
                    <td>
                      {canManage && (
                        <div className="ac-actions">
                          <button type="button" className="ac-btn" onClick={() => openEdit(item)}>
                            编辑
                          </button>
                          <button
                            type="button"
                            className="ac-btn ac-btn-danger"
                            onClick={() => setDeleteDomain(item)}
                          >
                            删除
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <>
            <div className="ac-toolbar">
              <div className="ac-tabs">
                {(
                  [
                    ['all', `全部 ${inqCounts.total}`],
                    ['pending', `待处理 ${inqCounts.pending}`],
                    ['contacted', `已联系 ${inqCounts.contacted}`],
                    ['archived', `已归档 ${inqCounts.archived}`],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={`ac-tab${inqStatus === k ? ' is-active' : ''}`}
                    onClick={() => setInqStatus(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="ac-table-wrap">
              <table className="ac-table">
                <thead>
                  <tr>
                    <th>状态 / 时间</th>
                    <th>目标藏品</th>
                    <th>买家 / 联系邮箱</th>
                    <th>预算意向</th>
                    <th>询价说明</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {!loading && inquiries.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ color: 'var(--muted)' }}>
                        暂无买家询价记录。
                      </td>
                    </tr>
                  )}
                  {inquiries.map(inq => (
                    <tr key={inq.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span
                          className={`ac-badge${
                            inq.status === 'pending'
                              ? ' ac-badge-accent'
                              : ' ac-badge-muted'
                          }`}
                        >
                          {inq.status === 'pending' ? '待处理' : inq.status === 'contacted' ? '已联系' : '已归档'}
                        </span>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)', marginTop: 4 }}>
                          {formatAdminTime(inq.createdAt)}
                        </div>
                      </td>
                      <td>
                        <strong style={{ fontFamily: 'var(--font-mono)' }}>{inq.domainName}</strong>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{inq.buyerName}</div>
                        <a
                          href={`mailto:${inq.buyerEmail}?subject=${encodeURIComponent(`Re: ${inq.domainName} Domain Inquiry`)}`}
                          style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--accent)' }}
                        >
                          {inq.buyerEmail}
                        </a>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>{inq.budget || '—'}</td>
                      <td style={{ maxWidth: 340, fontSize: '0.84rem', whiteSpace: 'pre-wrap' }}>{inq.message}</td>
                      <td>
                        {canManage && (
                          <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
                            {inq.status !== 'contacted' && (
                              <button
                                type="button"
                                className="ac-btn ac-btn-primary"
                                onClick={() => void patchInquiryStatus(inq.id, 'contacted')}
                              >
                                标记已联系
                              </button>
                            )}
                            {inq.status !== 'archived' && (
                              <button
                                type="button"
                                className="ac-btn"
                                onClick={() => void patchInquiryStatus(inq.id, 'archived')}
                              >
                                归档
                              </button>
                            )}
                            <button
                              type="button"
                              className="ac-btn ac-btn-danger"
                              onClick={() => setDeleteInquiry(inq)}
                            >
                              删除
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <AdminModal
        open={modalOpen}
        title={form.id ? `编辑域名藏品 · ${form.domain}` : '新增域名藏品'}
        width="min(780px, 95vw)"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={e => void saveDomain(e)}>
          <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '180px minmax(0, 1fr)', gap: 16, alignItems: 'center' }}>
              <div
                style={{
                  height: 150,
                  border: '1px solid var(--line-strong)',
                  borderRadius: 'var(--radius-control)',
                  background: 'var(--bg-elevated)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <DomainSigil3D kind={form.sigil} />
              </div>
              <div className="ac-form-grid">
                <div className="ac-field">
                  <label>完整域名 *</label>
                  <input
                    className="ac-input"
                    required
                    placeholder="如：SHANSE.DEV 或 EXAMPLE.COM"
                    value={form.domain}
                    onChange={e => setForm({ ...form, domain: e.target.value })}
                  />
                </div>
                <div className="ac-field">
                  <label>跳转链接（留空自动 https://）</label>
                  <input
                    className="ac-input"
                    placeholder="https://example.com"
                    value={form.href}
                    onChange={e => setForm({ ...form, href: e.target.value })}
                  />
                </div>
                <div className="ac-field">
                  <label>3D 展台雕塑造型</label>
                  <SwissSelect
                    ariaLabel="3D 雕塑造型"
                    value={form.sigil}
                    onChange={v => setForm({ ...form, sigil: v as SigilKind })}
                    options={SIGIL_OPTIONS}
                  />
                </div>
                <div className="ac-field">
                  <label>藏品铭牌状态</label>
                  <SwissSelect
                    ariaLabel="藏品铭牌状态"
                    value={form.tierStatus}
                    onChange={v => {
                      const nextTier = v as typeof form.tierStatus
                      setForm({
                        ...form,
                        tierStatus: nextTier,
                        allowInquiry:
                          nextTier === 'vault' ? false : nextTier === 'inquire' ? true : form.allowInquiry,
                      })
                    }}
                    options={[
                      { value: 'active', label: '主站服役' },
                      { value: 'vault', label: '馆藏非卖' },
                      { value: 'inquire', label: '开放询价' },
                    ]}
                  />
                </div>
              </div>
            </div>

            <div className="ac-form-grid">
              <div className="ac-field">
                <label>中文短标（Tag ZH）</label>
                <input
                  className="ac-input"
                  placeholder="如：主站旗舰 / 单字符极品"
                  value={form.tagZh}
                  onChange={e => setForm({ ...form, tagZh: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>英文短标（Tag EN）</label>
                <input
                  className="ac-input"
                  placeholder="e.g. Flagship / Single-Char"
                  value={form.tagEn}
                  onChange={e => setForm({ ...form, tagEn: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>中文藏品释义</label>
                <textarea
                  className="ac-textarea"
                  rows={2}
                  value={form.noteZh}
                  onChange={e => setForm({ ...form, noteZh: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>英文藏品释义</label>
                <textarea
                  className="ac-textarea"
                  rows={2}
                  value={form.noteEn}
                  onChange={e => setForm({ ...form, noteEn: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>注册局 / 后缀备注（选填）</label>
                <input
                  className="ac-input"
                  placeholder="如：NIC.SS · 2-Letter Symmetric"
                  value={form.registryInfo}
                  onChange={e => setForm({ ...form, registryInfo: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>询价参考预期（选填，显示在询价弹窗）</label>
                <input
                  className="ac-input"
                  placeholder="如：$8,000+ USD / 仅接受优质项目合作"
                  value={form.priceHint}
                  onChange={e => setForm({ ...form, priceHint: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>展厅排序权重（越小越靠前）</label>
                <input
                  type="number"
                  className="ac-input"
                  value={form.sortOrder}
                  onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })}
                />
              </div>
              <div className="ac-field" style={{ justifyContent: 'flex-end', gap: 10 }}>
                <label className="ac-toggle-row" style={form.tierStatus === 'vault' ? { opacity: 0.6 } : undefined}>
                  <input
                    type="checkbox"
                    className="sw-switch"
                    checked={form.tierStatus !== 'vault' && form.allowInquiry}
                    disabled={form.tierStatus === 'vault'}
                    onChange={e => setForm({ ...form, allowInquiry: e.target.checked })}
                  />
                  <span>
                    开放前台「发起询价」按钮
                    {form.tierStatus === 'vault' ? '（馆藏非卖品自动关闭）' : ''}
                  </span>
                </label>
                <label className="ac-toggle-row">
                  <input
                    type="checkbox"
                    className="sw-switch"
                    checked={form.enabled}
                    onChange={e => setForm({ ...form, enabled: e.target.checked })}
                  />
                  <span>在前台 /domains 展厅公开陈列</span>
                </label>
              </div>
            </div>
          </div>

          <div className="ac-modal-foot">
            <button type="button" className="ac-btn" onClick={() => setModalOpen(false)}>
              取消
            </button>
            <button type="submit" className="ac-btn ac-btn-primary" disabled={saving}>
              {saving ? '保存中…' : '保存藏品'}
            </button>
          </div>
        </form>
      </AdminModal>

      <ConfirmDialog
        open={Boolean(deleteDomain)}
        title="移除域名藏品"
        message={`确认从展厅移除「${deleteDomain?.domain}」吗？`}
        confirmLabel="确认删除"
        onClose={() => setDeleteDomain(null)}
        onConfirm={async () => {
          if (!deleteDomain) return
          await adminApi(`/domains/${encodeURIComponent(deleteDomain.id)}`, { method: 'DELETE' })
          setDeleteDomain(null)
          setRev(r => r + 1)
          toast.success('已移除该域名藏品')
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteInquiry)}
        title="删除询价记录"
        message={`确认删除来自「${deleteInquiry?.buyerName}」的询价记录吗？`}
        confirmLabel="确认删除"
        onClose={() => setDeleteInquiry(null)}
        onConfirm={async () => {
          if (!deleteInquiry) return
          await adminApi(`/domain-inquiries/${encodeURIComponent(deleteInquiry.id)}`, { method: 'DELETE' })
          setDeleteInquiry(null)
          setRev(r => r + 1)
          onCountsChanged?.()
          toast.success('已删除该询价记录')
        }}
      />
    </div>
  )
}
