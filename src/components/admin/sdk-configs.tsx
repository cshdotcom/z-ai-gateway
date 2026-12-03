'use client';

import React, { useEffect, useState } from 'react';
import { useApi } from './auth-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Settings, Plus, Trash2, Edit, CheckCircle, XCircle } from 'lucide-react';

interface SdkConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  token: string;
  userId: string;
  chatId: string;
  platform: string;
  isActive: boolean;
  compatibilityMode: boolean;
  createdAt: string;
}

export default function SdkConfigs() {
  const { request } = useApi();
  const [configs, setConfigs] = useState<SdkConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    baseUrl: '',
    apiKey: '',
    token: '',
    userId: '',
    chatId: '',
    platform: 'zai',
    isActive: true,
    compatibilityMode: false,
  });

  useEffect(() => {
    loadConfigs();
  }, []);

  const loadConfigs = async () => {
    try {
      const res = await request('/api/admin/sdk-configs');
      if (res.ok) {
        const data = await res.json();
        setConfigs(data.configs || []);
      }
    } catch (err) {
      console.error('Load configs error:', err);
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditId(null);
    setForm({ name: '', baseUrl: '', apiKey: '', token: '', userId: '', chatId: '', platform: 'zai', isActive: true, compatibilityMode: false });
    setDialogOpen(true);
  };

  const openEdit = (config: SdkConfig) => {
    setEditId(config.id);
    setForm({
      name: config.name,
      baseUrl: config.baseUrl,
      apiKey: '',
      token: '',
      userId: config.userId,
      chatId: config.chatId,
      platform: config.platform,
      isActive: config.isActive,
      compatibilityMode: config.compatibilityMode || false,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    try {
      if (editId) {
        const res = await request(`/api/admin/sdk-configs/${editId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data.error || '更新失败');
          return;
        }
      } else {
        // 兼容模式无需填写连接字段；手动模式才校验必填
        if (!form.compatibilityMode && (!form.baseUrl || !form.apiKey || !form.token || !form.userId || !form.chatId)) {
          alert('手动模式需要填写 Base URL / API Key / Token / User ID / Chat ID（或开启兼容模式）');
          return;
        }
        const res = await request('/api/admin/sdk-configs', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data.error || '创建失败');
          return;
        }
      }
      setDialogOpen(false);
      loadConfigs();
    } catch (err) {
      console.error('Save config error:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除此配置吗？')) return;
    try {
      await request(`/api/admin/sdk-configs/${id}`, { method: 'DELETE' });
      loadConfigs();
    } catch (err) {
      console.error('Delete config error:', err);
    }
  };

  const toggleActive = async (config: SdkConfig) => {
    try {
      await request(`/api/admin/sdk-configs/${config.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !config.isActive }),
      });
      loadConfigs();
    } catch (err) {
      console.error('Toggle active error:', err);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-slate-400">加载中...</div>;
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-white">SDK 配置</h2>
          <p className="text-slate-400 mt-1 text-sm">管理 Z AI SDK 的 API 调用配置</p>
        </div>
        <Button onClick={openCreate} className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm">
          <Plus className="w-4 h-4 mr-1 md:mr-2" />
          <span className="hidden sm:inline">新建配置</span>
          <span className="sm:hidden">新建</span>
        </Button>
      </div>

      {/* Configs List */}
      <div className="grid gap-3 md:gap-4">
        {configs.map((config) => (
          <Card key={config.id} className={`bg-slate-800/50 border ${config.isActive ? 'border-emerald-500/30' : 'border-slate-700'}`}>
            <CardHeader className="pb-2 md:pb-3 p-3 md:p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 md:gap-3 min-w-0">
                  <CardTitle className="text-white text-base md:text-lg truncate">{config.name}</CardTitle>
                  {config.isActive ? (
                    <span className="flex items-center gap-1 text-xs bg-emerald-500/10 text-emerald-400 px-1.5 md:px-2 py-0.5 rounded-full shrink-0">
                      <CheckCircle className="w-3 h-3" /> <span className="hidden sm:inline">活跃</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs bg-slate-600/50 text-slate-400 px-1.5 md:px-2 py-0.5 rounded-full shrink-0">
                      <XCircle className="w-3 h-3" /> <span className="hidden sm:inline">停用</span>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 md:gap-2 shrink-0">
                  <Button variant="ghost" size="sm" onClick={() => toggleActive(config)} className="text-slate-400 hover:text-white h-9 w-9 md:h-8 md:w-8 p-0">
                    <Switch checked={config.isActive} />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(config)} className="text-slate-400 hover:text-white h-9 w-9 md:h-8 md:w-8 p-0">
                    <Edit className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleDelete(config.id)} className="text-slate-400 hover:text-red-400 h-9 w-9 md:h-8 md:w-8 p-0">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 md:gap-3 text-sm">
                <div>
                  <span className="text-slate-500 text-xs">Base URL</span>
                  <p className="text-slate-300 mt-0.5 font-mono text-xs break-all">{config.baseUrl}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">API Key</span>
                  <p className="text-slate-300 mt-0.5 font-mono text-xs truncate">{config.apiKey}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Token</span>
                  <p className="text-slate-300 mt-0.5 font-mono text-xs truncate">{config.token}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">User ID</span>
                  <p className="text-slate-300 mt-0.5 font-mono text-xs truncate">{config.userId}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Chat ID</span>
                  <p className="text-slate-300 mt-0.5 font-mono text-xs truncate">{config.chatId}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">平台</span>
                  <p className="text-slate-300 mt-0.5">{config.platform}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">兼容模式</span>
                  <p className="mt-0.5">{config.compatibilityMode ? (
                    <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400">已开启</span>
                  ) : (
                    <span className="text-xs text-slate-500">关闭</span>
                  )}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
        {configs.length === 0 && (
          <Card className="bg-slate-800/50 border-slate-700">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Settings className="w-12 h-12 text-slate-600 mb-4" />
              <p className="text-slate-400">暂无 SDK 配置</p>
              <Button onClick={openCreate} className="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white">
                创建第一个配置
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bg-slate-800 border-slate-700 max-w-lg w-[calc(100%-2rem)] max-h-[85vh]">
          <DialogHeader>
            <DialogTitle className="text-white">{editId ? '编辑配置' : '新建配置'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto max-h-[55vh] pr-1">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">配置名称</label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="例如: production"
                className="bg-slate-900/50 border-slate-600 text-white"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">Base URL{form.compatibilityMode ? "" : " *"}</label>
              <Input
                value={form.baseUrl}
                onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
                placeholder="https://ww1.910500.xyz/v1"
                className="bg-slate-900/50 border-slate-600 text-white font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">API Key{form.compatibilityMode ? "" : " *"}</label>
              <Input
                value={form.apiKey}
                onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                placeholder="eyJhbGci..."
                className="bg-slate-900/50 border-slate-600 text-white font-mono text-sm"
              />
              {editId && <p className="text-xs text-slate-500">留空则不修改</p>}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">Token{form.compatibilityMode ? "" : " *"}</label>
              <Input
                value={form.token}
                onChange={(e) => setForm({ ...form, token: e.target.value })}
                placeholder="eyJhbGci..."
                className="bg-slate-900/50 border-slate-600 text-white font-mono text-sm"
              />
              {editId && <p className="text-xs text-slate-500">留空则不修改</p>}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">User ID{form.compatibilityMode ? "" : " *"}</label>
              <Input
                value={form.userId}
                onChange={(e) => setForm({ ...form, userId: e.target.value })}
                placeholder="a74e0a9e-..."
                className="bg-slate-900/50 border-slate-600 text-white font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">Chat ID{form.compatibilityMode ? "" : " *"}</label>
              <Input
                value={form.chatId}
                onChange={(e) => setForm({ ...form, chatId: e.target.value })}
                placeholder="chat-bef886b5-..."
                className="bg-slate-900/50 border-slate-600 text-white font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">平台</label>
              <Input
                value={form.platform}
                onChange={(e) => setForm({ ...form, platform: e.target.value })}
                placeholder="zai"
                className="bg-slate-900/50 border-slate-600 text-white"
              />
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} />
              <label className="text-sm text-slate-300">设为活跃配置</label>
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
              <Switch checked={form.compatibilityMode} onCheckedChange={(v) => setForm({ ...form, compatibilityMode: v })} />
              <div>
                <label className="text-sm text-slate-300">兼容模式（推荐）</label>
                <p className="text-xs text-slate-500">开启后直接使用部署环境内置的 Z.AI SDK 配置连接，无需填写 Base URL / API Key 等任何内容</p>
              </div>
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="ghost" onClick={() => setDialogOpen(false)} className="text-slate-400 w-full sm:w-auto">取消</Button>
            <Button onClick={handleSave} className="bg-emerald-600 hover:bg-emerald-700 text-white w-full sm:w-auto">
              {editId ? '保存' : '创建'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
