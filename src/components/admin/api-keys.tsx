'use client';

import React, { useEffect, useState } from 'react';
import { useApi } from './auth-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Key, Plus, Trash2, Edit, Copy, Check, AlertCircle, Shield, Zap, FlaskConical, Loader2, Clock, CheckCircle2, XCircle } from 'lucide-react';

interface UserGroup {
  id: string;
  name: string;
}

interface ApiKeyItem {
  id: string;
  key: string;
  name: string;
  quotaLimit: number;
  quotaUsed: number;
  rateLimit: number;
  tokenLimitDaily?: number;
  isActive: boolean;
  expiresAt: string | null;
  groupId: string | null;
  compatibilityMode: boolean;
  createdAt: string;
  _count?: { usageLogs: number };
  group?: UserGroup | null;
}

interface TestResult {
  loading: boolean;
  success?: boolean;
  responseTime?: number;
  modelsCount?: number;
  error?: string;
}

export default function ApiKeys() {
  const { request } = useApi();
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});
  const [form, setForm] = useState({
    name: '',
    quotaLimit: 0,
    rateLimit: 60,
    tokenLimitDaily: 0,
    isActive: true,
    expiresAt: '',
    groupId: '',
    compatibilityMode: false,
  });

  useEffect(() => {
    loadKeys();
    loadGroups();
  }, []);

  const loadKeys = async () => {
    try {
      const res = await request('/api/admin/api-keys');
      if (res.ok) {
        const data = await res.json();
        setKeys(data.keys || []);
      }
    } catch (err) {
      console.error('Load keys error:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadGroups = async () => {
    try {
      const res = await request('/api/admin/user-groups');
      if (res.ok) {
        const data = await res.json();
        setGroups(data.groups || []);
      }
    } catch (err) {
      console.error('Load groups error:', err);
    }
  };

  const openCreate = () => {
    setEditId(null);
    setNewKey(null);
    setForm({ name: '', quotaLimit: 0, rateLimit: 60, isActive: true, expiresAt: '', groupId: '', compatibilityMode: false, tokenLimitDaily: 0 });
    setDialogOpen(true);
  };

  const openEdit = (keyItem: ApiKeyItem) => {
    setEditId(keyItem.id);
    setNewKey(null);
    setForm({
      name: keyItem.name,
      quotaLimit: keyItem.quotaLimit,
      rateLimit: keyItem.rateLimit,
      isActive: keyItem.isActive,
      expiresAt: keyItem.expiresAt ? new Date(keyItem.expiresAt).toISOString().slice(0, 10) : '',
      groupId: keyItem.groupId || '',
      compatibilityMode: keyItem.compatibilityMode,
      tokenLimitDaily: (keyItem as Record<string, unknown>).tokenLimitDaily as number ?? 0,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    try {
      if (editId) {
        const res = await request(`/api/admin/api-keys/${editId}`, {
          method: 'PUT',
          body: JSON.stringify({
            ...form,
            groupId: form.groupId || null,
            expiresAt: form.expiresAt || null,
          }),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data.error || '更新失败');
          return;
        }
      } else {
        if (!form.name) {
          alert('请输入密钥名称');
          return;
        }
        const res = await request('/api/admin/api-keys', {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            groupId: form.groupId || null,
            expiresAt: form.expiresAt || null,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setNewKey(data.key);
        } else {
          const data = await res.json();
          alert(data.error || '创建失败');
          return;
        }
      }
      loadKeys();
      if (!editId) return;
      setDialogOpen(false);
    } catch (err) {
      console.error('Save key error:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除此密钥吗？')) return;
    try {
      await request(`/api/admin/api-keys/${id}`, { method: 'DELETE' });
      loadKeys();
    } catch (err) {
      console.error('Delete key error:', err);
    }
  };

  const copyKey = async (key: string, id: string) => {
    await navigator.clipboard.writeText(key);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleTestKey = async (keyItem: ApiKeyItem) => {
    setTestResults(prev => ({ ...prev, [keyItem.id]: { loading: true } }));

    try {
      const res = await request('/api/admin/api-keys/test', {
        method: 'POST',
        body: JSON.stringify({ keyId: keyItem.id }),
      });

      const data = await res.json();
      if (res.ok) {
        setTestResults(prev => ({
          ...prev,
          [keyItem.id]: {
            loading: false,
            success: data.success,
            responseTime: data.responseTime,
            modelsCount: data.modelsCount,
            error: data.error,
          },
        }));
      } else {
        setTestResults(prev => ({
          ...prev,
          [keyItem.id]: {
            loading: false,
            success: false,
            error: data.error || '测试失败',
          },
        }));
      }
    } catch (err) {
      setTestResults(prev => ({
        ...prev,
        [keyItem.id]: {
          loading: false,
          success: false,
          error: err instanceof Error ? err.message : '网络错误',
        },
      }));
    }

    // Auto-clear result after 15 seconds
    setTimeout(() => {
      setTestResults(prev => {
        const next = { ...prev };
        delete next[keyItem.id];
        return next;
      });
    }, 15000);
  };

  const getQuotaPercent = (keyItem: ApiKeyItem) => {
    if (keyItem.quotaLimit === 0) return 0;
    return Math.min(100, (keyItem.quotaUsed / keyItem.quotaLimit) * 100);
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-slate-400">加载中...</div>;
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-white">API 密钥</h2>
          <p className="text-slate-400 mt-1 text-sm">管理分配给用户的 API 密钥和额度</p>
        </div>
        <Button onClick={openCreate} className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm">
          <Plus className="w-4 h-4 mr-1 md:mr-2" />
          <span className="hidden sm:inline">创建密钥</span>
          <span className="sm:hidden">创建</span>
        </Button>
      </div>

      {/* API Endpoint Info */}
      <Card className="bg-slate-800/50 border-slate-700">
        <CardContent className="p-3 md:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4 text-sm">
            <div>
              <span className="text-slate-500 text-xs">API 端点 (Chat)</span>
              <p className="text-emerald-400 font-mono mt-0.5 text-xs md:text-sm break-all">{typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/chat/completions</p>
            </div>
            <div>
              <span className="text-slate-500 text-xs">认证方式</span>
              <p className="text-slate-300 mt-0.5 text-xs md:text-sm">Authorization: Bearer sk-xxx</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Keys Grid */}
      <div className="grid gap-3 md:gap-4">
        {keys.map((keyItem) => {
          const testResult = testResults[keyItem.id];
          return (
            <Card key={keyItem.id} className={`bg-slate-800/50 border ${keyItem.isActive ? 'border-slate-700' : 'border-red-500/30 opacity-60'}`}>
              <CardHeader className="pb-2 md:pb-3 p-3 md:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 md:gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
                      <Key className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-white text-base md:text-lg">{keyItem.name}</CardTitle>
                        {keyItem.group && (
                          <span className="text-xs px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 flex items-center gap-1">
                            <Shield className="w-3 h-3" />
                            {keyItem.group.name}
                          </span>
                        )}
                        {keyItem.compatibilityMode && (
                          <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 flex items-center gap-1">
                            <Zap className="w-3 h-3" />
                            兼容
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <code className="text-xs text-slate-400 font-mono bg-slate-700/50 px-2 py-0.5 rounded truncate max-w-[160px] md:max-w-none">
                          {keyItem.key.slice(0, 12)}...{keyItem.key.slice(-4)}
                        </code>
                        <button onClick={() => copyKey(keyItem.key, keyItem.id)} className="text-slate-500 hover:text-white transition-colors shrink-0">
                          {copiedId === keyItem.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 md:gap-2 shrink-0">
                    {/* Test Button */}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleTestKey(keyItem)}
                      disabled={testResult?.loading}
                      className="text-slate-400 hover:text-emerald-400 h-9 w-9 md:h-8 md:w-auto p-0 md:px-2 md:gap-1.5"
                      title="测试密钥"
                    >
                      {testResult?.loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : testResult?.success === true ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : testResult?.success === false ? (
                        <XCircle className="w-4 h-4 text-red-400" />
                      ) : (
                        <FlaskConical className="w-4 h-4" />
                      )}
                      <span className="hidden md:inline text-xs">测试</span>
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => openEdit(keyItem)} className="text-slate-400 hover:text-white h-9 w-9 md:h-8 md:w-8 p-0">
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(keyItem.id)} className="text-slate-400 hover:text-red-400 h-9 w-9 md:h-8 md:w-8 p-0">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 text-sm">
                  <div>
                    <span className="text-slate-500 text-xs">额度</span>
                    <div className="mt-1">
                      {keyItem.quotaLimit === 0 ? (
                        <span className="text-emerald-400 text-xs md:text-sm">无限制</span>
                      ) : (
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-slate-400">{keyItem.quotaUsed.toLocaleString()}/{keyItem.quotaLimit.toLocaleString()}</span>
                            <span className="text-slate-400">{getQuotaPercent(keyItem).toFixed(0)}%</span>
                          </div>
                          <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${getQuotaPercent(keyItem) > 90 ? 'bg-red-500' : getQuotaPercent(keyItem) > 70 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${getQuotaPercent(keyItem)}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500 text-xs">频率限制</span>
                    <p className="text-slate-300 mt-0.5 text-xs md:text-sm">{keyItem.rateLimit} 次/分</p>
                  </div>
                  <div>
                    <span className="text-slate-500 text-xs">调用次数</span>
                    <p className="text-slate-300 mt-0.5 text-xs md:text-sm">{keyItem._count?.usageLogs || 0} 次</p>
                  </div>
                  <div>
                    <span className="text-slate-500 text-xs">过期时间</span>
                    <p className="text-slate-300 mt-0.5 text-xs md:text-sm">{keyItem.expiresAt ? new Date(keyItem.expiresAt).toLocaleDateString('zh-CN') : '永不过期'}</p>
                  </div>
                </div>

                {/* Test Result Inline */}
                {testResult && !testResult.loading && (
                  <div className={`mt-3 rounded-lg p-2.5 flex items-center gap-3 flex-wrap text-xs ${
                    testResult.success
                      ? 'bg-emerald-500/5 border border-emerald-500/20'
                      : 'bg-red-500/5 border border-red-500/20'
                  }`}>
                    {testResult.success ? (
                      <>
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400 font-medium">连接成功</span>
                        </div>
                        {testResult.responseTime !== undefined && (
                          <div className="flex items-center gap-1 text-slate-400">
                            <Clock className="w-3 h-3" />
                            <span>{testResult.responseTime}ms</span>
                          </div>
                        )}
                        {testResult.modelsCount !== undefined && (
                          <div className="text-slate-400">
                            {testResult.modelsCount} 个可用模型
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <XCircle className="w-3.5 h-3.5 text-red-400" />
                        <span className="text-red-400 font-medium">连接失败</span>
                        {testResult.error && (
                          <span className="text-slate-400 ml-1">- {testResult.error}</span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
        {keys.length === 0 && (
          <Card className="bg-slate-800/50 border-slate-700">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Key className="w-12 h-12 text-slate-600 mb-4" />
              <p className="text-slate-400">暂无 API 密钥</p>
              <Button onClick={openCreate} className="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white">
                创建第一个密钥
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(v) => { if (!newKey) setDialogOpen(v); }}>
        <DialogContent className="bg-slate-800 border-slate-700 max-w-lg w-[calc(100%-2rem)] max-h-[85vh]">
          <DialogHeader>
            <DialogTitle className="text-white">{editId ? '编辑密钥' : '创建密钥'}</DialogTitle>
          </DialogHeader>

          {newKey ? (
            <div className="space-y-4">
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4">
                <p className="text-emerald-400 text-sm font-medium mb-2">密钥已创建！请立即复制保存</p>
                <div className="flex items-center gap-2">
                  <code className="text-white font-mono text-xs bg-slate-900/50 px-3 py-2 rounded flex-1 overflow-hidden break-all">{newKey}</code>
                  <Button size="sm" onClick={() => copyKey(newKey, 'new')} className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0">
                    {copiedId === 'new' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </Button>
                </div>
                <p className="text-amber-400 text-xs mt-2 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>此密钥仅显示一次，关闭后将无法再次查看</span>
                </p>
              </div>
              <Button onClick={() => { setDialogOpen(false); setNewKey(null); }} className="w-full bg-slate-700 hover:bg-slate-600 text-white">
                我已保存密钥，关闭
              </Button>
            </div>
          ) : (
            <>
              <div className="space-y-4 overflow-y-auto max-h-[55vh] pr-1">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">密钥名称</label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="例如: 用户A的密钥"
                    className="bg-slate-900/50 border-slate-600 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Token 额度 (0=无限)</label>
                  <Input
                    type="number"
                    value={form.quotaLimit}
                    onChange={(e) => setForm({ ...form, quotaLimit: parseInt(e.target.value) || 0 })}
                    placeholder="0"
                    className="bg-slate-900/50 border-slate-600 text-white"
                  />
                  <p className="text-xs text-slate-500">密钥总 token 用量上限（输入+输出）</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Token 日限额 (0=无限)</label>
                  <Input
                    type="number"
                    value={form.tokenLimitDaily}
                    onChange={(e) => setForm({ ...form, tokenLimitDaily: parseInt(e.target.value) || 0 })}
                    placeholder="0"
                    className="bg-slate-900/50 border-slate-600 text-white"
                  />
                  <p className="text-xs text-slate-500">本密钥每日 token 用量上限（按 UTC 日重置）</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">频率限制 (次/分钟)</label>
                  <Input
                    type="number"
                    value={form.rateLimit}
                    onChange={(e) => setForm({ ...form, rateLimit: parseInt(e.target.value) || 60 })}
                    placeholder="60"
                    className="bg-slate-900/50 border-slate-600 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">过期时间 (留空=永不过期)</label>
                  <Input
                    type="date"
                    value={form.expiresAt}
                    onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                    className="bg-slate-900/50 border-slate-600 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">用户组</label>
                  <Select value={form.groupId} onValueChange={(v) => setForm({ ...form, groupId: v === '_none' ? '' : v })}>
                    <SelectTrigger className="bg-slate-900/50 border-slate-600 text-white">
                      <SelectValue placeholder="无用户组" />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-800 border-slate-700">
                      <SelectItem value="_none">无用户组</SelectItem>
                      {groups.map((g) => (
                        <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-slate-500">用户组的安全策略将自动应用于该密钥的所有 API 调用</p>
                </div>
                <div className="flex items-center gap-3">
                  <Switch checked={form.compatibilityMode} onCheckedChange={(v) => setForm({ ...form, compatibilityMode: v })} />
                  <div>
                    <label className="text-sm text-slate-300">兼容模式</label>
                    <p className="text-xs text-slate-500">开启后直接使用系统 SDK 配置，无需额外设置</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Switch checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} />
                  <label className="text-sm text-slate-300">启用密钥</label>
                </div>
              </div>
              <DialogFooter className="flex-col sm:flex-row gap-2">
                <Button variant="ghost" onClick={() => setDialogOpen(false)} className="text-slate-400 w-full sm:w-auto">取消</Button>
                <Button onClick={handleSave} className="bg-emerald-600 hover:bg-emerald-700 text-white w-full sm:w-auto">
                  {editId ? '保存' : '创建'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
