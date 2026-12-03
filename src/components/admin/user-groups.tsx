'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useApi } from './auth-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import {
  Users,
  Shield,
  Plus,
  Trash2,
  Edit,
  CheckCircle,
  XCircle,
  ChevronDown,
  FileText,
  Key,
  ArrowUp,
  ArrowDown,
  Info,
} from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────

interface UserGroup {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  isActive: boolean;
  priority: number;
  tokenLimitDaily: number;
  tokenLimitTotal: number;
  createdAt: string;
  updatedAt: string;
  _count: {
    policies: number;
    apiKeys: number;
  };
}

interface SecurityPolicy {
  id: string;
  name: string;
  groupId: string;
  type: 'system' | 'prepend' | 'append' | 'constraint';
  content: string;
  priority: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  group: {
    id: string;
    name: string;
  };
}

type PolicyType = 'system' | 'prepend' | 'append' | 'constraint';

const POLICY_TYPE_INFO: Record<PolicyType, { label: string; description: string; color: string }> = {
  system: {
    label: 'System',
    description: 'Added to system message in chat completions',
    color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  },
  prepend: {
    label: 'Prepend',
    description: 'Prepended to first user message',
    color: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
  },
  append: {
    label: 'Append',
    description: 'Appended to last user message',
    color: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  },
  constraint: {
    label: 'Constraint',
    description: 'Added as numbered constraint list in system message',
    color: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  },
};

// ─── Component ───────────────────────────────────────────────────────────────

export default function UserGroups() {
  const { request } = useApi();

  // ── User Groups State ──
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupEditId, setGroupEditId] = useState<string | null>(null);
  const [groupForm, setGroupForm] = useState({
    name: '',
    description: '',
    systemPrompt: '',
    isActive: true,
    priority: 0,
    tokenLimitDaily: 0,
    tokenLimitTotal: 0,
  });
  const [deleteGroupDialogOpen, setDeleteGroupDialogOpen] = useState(false);
  const [deleteGroupId, setDeleteGroupId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // ── Security Policies State ──
  const [policies, setPolicies] = useState<SecurityPolicy[]>([]);
  const [policiesLoading, setPoliciesLoading] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [policyDialogOpen, setPolicyDialogOpen] = useState(false);
  const [policyEditId, setPolicyEditId] = useState<string | null>(null);
  const [policyForm, setPolicyForm] = useState({
    name: '',
    groupId: '',
    type: 'system' as PolicyType,
    content: '',
    priority: 0,
    isActive: true,
  });
  const [deletePolicyDialogOpen, setDeletePolicyDialogOpen] = useState(false);
  const [deletePolicyId, setDeletePolicyId] = useState<string | null>(null);
  const [policySaving, setPolicySaving] = useState(false);

  // ── Load User Groups ──
  const loadGroups = useCallback(async () => {
    try {
      const res = await request('/api/admin/user-groups');
      if (res.ok) {
        const data = await res.json();
        setGroups(data.groups || []);
      }
    } catch (err) {
      console.error('Load groups error:', err);
    } finally {
      setGroupsLoading(false);
    }
  }, [request]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  // ── Load Policies ──
  const loadPolicies = useCallback(async (groupId: string) => {
    if (!groupId) {
      setPolicies([]);
      return;
    }
    setPoliciesLoading(true);
    try {
      const res = await request(`/api/admin/security-policies?groupId=${groupId}`);
      if (res.ok) {
        const data = await res.json();
        setPolicies(data.policies || []);
      }
    } catch (err) {
      console.error('Load policies error:', err);
    } finally {
      setPoliciesLoading(false);
    }
  }, [request]);

  useEffect(() => {
    if (selectedGroupId) {
      loadPolicies(selectedGroupId);
    } else {
      setPolicies([]);
    }
  }, [selectedGroupId, loadPolicies]);

  // ── Group CRUD ──
  const openCreateGroup = () => {
    setGroupEditId(null);
    setGroupForm({ name: '', description: '', systemPrompt: '', isActive: true, priority: 0, tokenLimitDaily: 0, tokenLimitTotal: 0 });
    setGroupDialogOpen(true);
  };

  const openEditGroup = (group: UserGroup) => {
    setGroupEditId(group.id);
    setGroupForm({
      name: group.name,
      description: group.description,
      systemPrompt: group.systemPrompt,
      isActive: group.isActive,
      priority: group.priority,
      tokenLimitDaily: group.tokenLimitDaily ?? 0,
      tokenLimitTotal: group.tokenLimitTotal ?? 0,
    });
    setGroupDialogOpen(true);
  };

  const handleSaveGroup = async () => {
    if (!groupForm.name.trim()) {
      alert('请输入用户组名称');
      return;
    }
    setSaving(true);
    try {
      if (groupEditId) {
        const res = await request(`/api/admin/user-groups/${groupEditId}`, {
          method: 'PUT',
          body: JSON.stringify(groupForm),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data.error || '更新失败');
          return;
        }
      } else {
        const res = await request('/api/admin/user-groups', {
          method: 'POST',
          body: JSON.stringify(groupForm),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data.error || '创建失败');
          return;
        }
      }
      setGroupDialogOpen(false);
      loadGroups();
    } catch (err) {
      console.error('Save group error:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!deleteGroupId) return;
    try {
      await request(`/api/admin/user-groups/${deleteGroupId}`, { method: 'DELETE' });
      setDeleteGroupDialogOpen(false);
      setDeleteGroupId(null);
      // If the deleted group was selected, clear selection
      if (selectedGroupId === deleteGroupId) {
        setSelectedGroupId('');
      }
      loadGroups();
    } catch (err) {
      console.error('Delete group error:', err);
    }
  };

  const toggleGroupActive = async (group: UserGroup) => {
    try {
      await request(`/api/admin/user-groups/${group.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !group.isActive }),
      });
      loadGroups();
    } catch (err) {
      console.error('Toggle group active error:', err);
    }
  };

  // ── Policy CRUD ──
  const openCreatePolicy = () => {
    setPolicyEditId(null);
    setPolicyForm({
      name: '',
      groupId: selectedGroupId,
      type: 'system',
      content: '',
      priority: 0,
      isActive: true,
    });
    setPolicyDialogOpen(true);
  };

  const openEditPolicy = (policy: SecurityPolicy) => {
    setPolicyEditId(policy.id);
    setPolicyForm({
      name: policy.name,
      groupId: policy.groupId,
      type: policy.type as PolicyType,
      content: policy.content,
      priority: policy.priority,
      isActive: policy.isActive,
    });
    setPolicyDialogOpen(true);
  };

  const handleSavePolicy = async () => {
    if (!policyForm.name.trim()) {
      alert('请输入策略名称');
      return;
    }
    if (!policyForm.groupId) {
      alert('请选择用户组');
      return;
    }
    if (!policyForm.content.trim()) {
      alert('请输入策略内容');
      return;
    }
    setPolicySaving(true);
    try {
      if (policyEditId) {
        const res = await request(`/api/admin/security-policies/${policyEditId}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: policyForm.name,
            type: policyForm.type,
            content: policyForm.content,
            priority: policyForm.priority,
            isActive: policyForm.isActive,
          }),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data.error || '更新失败');
          return;
        }
      } else {
        const res = await request('/api/admin/security-policies', {
          method: 'POST',
          body: JSON.stringify(policyForm),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data.error || '创建失败');
          return;
        }
      }
      setPolicyDialogOpen(false);
      loadPolicies(policyForm.groupId);
      loadGroups(); // Refresh counts
    } catch (err) {
      console.error('Save policy error:', err);
    } finally {
      setPolicySaving(false);
    }
  };

  const handleDeletePolicy = async () => {
    if (!deletePolicyId) return;
    try {
      await request(`/api/admin/security-policies/${deletePolicyId}`, { method: 'DELETE' });
      setDeletePolicyDialogOpen(false);
      setDeletePolicyId(null);
      if (selectedGroupId) {
        loadPolicies(selectedGroupId);
      }
      loadGroups(); // Refresh counts
    } catch (err) {
      console.error('Delete policy error:', err);
    }
  };

  const togglePolicyActive = async (policy: SecurityPolicy) => {
    try {
      await request(`/api/admin/security-policies/${policy.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !policy.isActive }),
      });
      if (selectedGroupId) {
        loadPolicies(selectedGroupId);
      }
    } catch (err) {
      console.error('Toggle policy active error:', err);
    }
  };

  const truncateText = (text: string, maxLen: number = 80) => {
    if (!text) return '—';
    return text.length > maxLen ? text.slice(0, maxLen) + '...' : text;
  };

  // ─── Loading State ──
  if (groupsLoading) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-400">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          加载中...
        </div>
      </div>
    );
  }

  // ─── Render ──
  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-white">用户组 & 安全策略</h2>
        <p className="text-slate-400 mt-1 text-sm">管理用户组及其关联的安全策略</p>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="groups" className="w-full">
        <TabsList className="bg-slate-800/50 border border-slate-700 w-fit">
          <TabsTrigger
            value="groups"
            className="data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400 data-[state=active]:border-emerald-500/20 text-slate-400 px-4"
          >
            <Users className="w-4 h-4 mr-1.5" />
            用户组
          </TabsTrigger>
          <TabsTrigger
            value="policies"
            className="data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400 data-[state=active]:border-emerald-500/20 text-slate-400 px-4"
          >
            <Shield className="w-4 h-4 mr-1.5" />
            安全策略
          </TabsTrigger>
        </TabsList>

        {/* ═══════════════════════════════════════════════════════════════════
            USER GROUPS TAB
        ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="groups" className="space-y-4">
          {/* Top action bar */}
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">
              共 <span className="text-slate-300 font-medium">{groups.length}</span> 个用户组
            </p>
            <Button
              onClick={openCreateGroup}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm"
            >
              <Plus className="w-4 h-4 mr-1 md:mr-2" />
              <span className="hidden sm:inline">创建用户组</span>
              <span className="sm:hidden">创建</span>
            </Button>
          </div>

          {/* Groups Grid */}
          <div className="grid gap-3 md:gap-4">
            {groups.map((group) => (
              <Card
                key={group.id}
                className={`bg-slate-800/50 border ${
                  group.isActive ? 'border-slate-700 hover:border-slate-600' : 'border-red-500/30 opacity-70'
                } transition-colors`}
              >
                <CardHeader className="pb-2 md:pb-3 p-3 md:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 md:gap-3 min-w-0">
                      <div className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
                        <Users className="w-4 h-4 md:w-5 md:h-5 text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CardTitle className="text-white text-base md:text-lg">{group.name}</CardTitle>
                          {group.isActive ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                            >
                              <CheckCircle className="w-3 h-3 mr-0.5" />
                              活跃
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 bg-red-500/10 text-red-400 border-red-500/20"
                            >
                              <XCircle className="w-3 h-3 mr-0.5" />
                              停用
                            </Badge>
                          )}
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 bg-slate-600/50 text-slate-400 border-slate-600"
                          >
                            <ArrowUp className="w-3 h-3 mr-0.5" />
                            P{group.priority}
                          </Badge>
                        </div>
                        {group.description && (
                          <p className="text-xs text-slate-500 mt-0.5 truncate max-w-xs md:max-w-md">
                            {group.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 md:gap-2 shrink-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={group.isActive}
                        onClick={() => toggleGroupActive(group)}
                        className="flex items-center h-9 w-9 md:h-8 md:w-8 justify-center rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        title={group.isActive ? '停用' : '启用'}
                      >
                        <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent transition-colors ${group.isActive ? 'bg-emerald-600' : 'bg-slate-700'}`}>
                          <span className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-lg ring-0 transition-transform ${group.isActive ? 'translate-x-4' : 'translate-x-0'}`} />
                        </span>
                      </button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditGroup(group)}
                        className="text-slate-400 hover:text-white h-9 w-9 md:h-8 md:w-8 p-0"
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDeleteGroupId(group.id);
                          setDeleteGroupDialogOpen(true);
                        }}
                        className="text-slate-400 hover:text-red-400 h-9 w-9 md:h-8 md:w-8 p-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4 text-sm">
                    <div>
                      <span className="text-slate-500 text-xs">系统提示词</span>
                      <p className="text-slate-400 mt-0.5 text-xs font-mono leading-relaxed">
                        {truncateText(group.systemPrompt, 100)}
                      </p>
                    </div>
                    <div className="flex items-start gap-4">
                      <div>
                        <span className="text-slate-500 text-xs">安全策略</span>
                        <div className="flex items-center gap-1 mt-0.5">
                          <Shield className="w-3.5 h-3.5 text-slate-500" />
                          <span className="text-slate-300 text-xs md:text-sm">
                            {group._count.policies}
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-500 text-xs">API 密钥</span>
                        <div className="flex items-center gap-1 mt-0.5">
                          <Key className="w-3.5 h-3.5 text-slate-500" />
                          <span className="text-slate-300 text-xs md:text-sm">
                            {group._count.apiKeys}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}

            {groups.length === 0 && (
              <Card className="bg-slate-800/50 border-slate-700">
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <Users className="w-12 h-12 text-slate-600 mb-4" />
                  <p className="text-slate-400">暂无用户组</p>
                  <p className="text-slate-500 text-xs mt-1">创建用户组来管理 API 密钥和安全策略</p>
                  <Button
                    onClick={openCreateGroup}
                    className="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    创建第一个用户组
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            SECURITY POLICIES TAB
        ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="policies" className="space-y-4">
          {/* Group selector + create button */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <div className="flex items-center gap-2 flex-1 w-full sm:w-auto">
              <Label className="text-sm text-slate-400 shrink-0">选择用户组</Label>
              <Select value={selectedGroupId} onValueChange={setSelectedGroupId}>
                <SelectTrigger className="bg-slate-800/50 border-slate-700 text-white w-full sm:w-[220px]">
                  <SelectValue placeholder="请选择用户组..." />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-700">
                  {groups.map((g) => (
                    <SelectItem key={g.id} value={g.id} className="text-slate-300 focus:text-white focus:bg-slate-700">
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {selectedGroupId && (
              <Button
                onClick={openCreatePolicy}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm w-full sm:w-auto"
              >
                <Plus className="w-4 h-4 mr-1 md:mr-2" />
                <span className="hidden sm:inline">创建策略</span>
                <span className="sm:hidden">创建策略</span>
              </Button>
            )}
          </div>

          {/* Policy type legend */}
          {selectedGroupId && (
            <Card className="bg-slate-800/30 border-slate-700/50">
              <CardContent className="p-3 md:p-4">
                <div className="flex items-center gap-1.5 mb-2">
                  <Info className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-xs text-slate-500 font-medium">策略类型说明</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {(Object.entries(POLICY_TYPE_INFO) as [PolicyType, typeof POLICY_TYPE_INFO[PolicyType]][]).map(
                    ([key, info]) => (
                      <div key={key} className="flex items-start gap-1.5">
                        <Badge variant="outline" className={`text-[10px] px-1.5 py-0 shrink-0 ${info.color}`}>
                          {info.label}
                        </Badge>
                        <span className="text-[10px] text-slate-500 leading-tight">{info.description}</span>
                      </div>
                    )
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* No group selected */}
          {!selectedGroupId && (
            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="flex flex-col items-center justify-center py-12">
                <ChevronDown className="w-10 h-10 text-slate-600 mb-3" />
                <p className="text-slate-400">请先选择一个用户组</p>
                <p className="text-slate-500 text-xs mt-1">安全策略属于特定的用户组</p>
              </CardContent>
            </Card>
          )}

          {/* Policies loading */}
          {selectedGroupId && policiesLoading && (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                加载策略...
              </div>
            </div>
          )}

          {/* Policies list */}
          {selectedGroupId && !policiesLoading && (
            <div className="grid gap-3 md:gap-4">
              {policies.map((policy) => {
                const typeInfo = POLICY_TYPE_INFO[policy.type as PolicyType] || POLICY_TYPE_INFO.system;
                return (
                  <Card
                    key={policy.id}
                    className={`bg-slate-800/50 border ${
                      policy.isActive ? 'border-slate-700 hover:border-slate-600' : 'border-red-500/30 opacity-70'
                    } transition-colors`}
                  >
                    <CardHeader className="pb-2 md:pb-3 p-3 md:p-6">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 md:gap-3 min-w-0">
                          <div className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-slate-700/50 flex items-center justify-center shrink-0">
                            <Shield className="w-4 h-4 md:w-5 md:h-5 text-slate-400" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <CardTitle className="text-white text-base md:text-lg">{policy.name}</CardTitle>
                              <Badge
                                variant="outline"
                                className={`text-[10px] px-1.5 py-0 ${typeInfo.color}`}
                              >
                                {typeInfo.label}
                              </Badge>
                              {policy.isActive ? (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                >
                                  <CheckCircle className="w-3 h-3 mr-0.5" />
                                  活跃
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 bg-red-500/10 text-red-400 border-red-500/20"
                                >
                                  <XCircle className="w-3 h-3 mr-0.5" />
                                  停用
                                </Badge>
                              )}
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 bg-slate-600/50 text-slate-400 border-slate-600"
                              >
                                <ArrowUp className="w-3 h-3 mr-0.5" />
                                P{policy.priority}
                              </Badge>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              属于 <span className="text-slate-400">{policy.group.name}</span>
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 md:gap-2 shrink-0">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={policy.isActive}
                            onClick={() => togglePolicyActive(policy)}
                            className="flex items-center h-9 w-9 md:h-8 md:w-8 justify-center rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                            title={policy.isActive ? '停用' : '启用'}
                          >
                            <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent transition-colors ${policy.isActive ? 'bg-emerald-600' : 'bg-slate-700'}`}>
                              <span className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-lg ring-0 transition-transform ${policy.isActive ? 'translate-x-4' : 'translate-x-0'}`} />
                            </span>
                          </button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditPolicy(policy)}
                            className="text-slate-400 hover:text-white h-9 w-9 md:h-8 md:w-8 p-0"
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setDeletePolicyId(policy.id);
                              setDeletePolicyDialogOpen(true);
                            }}
                            className="text-slate-400 hover:text-red-400 h-9 w-9 md:h-8 md:w-8 p-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
                      <div>
                        <span className="text-slate-500 text-xs">策略内容</span>
                        <div className="mt-1 bg-slate-900/50 rounded-md p-2.5 border border-slate-700/50">
                          <p className="text-xs text-slate-400 font-mono whitespace-pre-wrap leading-relaxed max-h-24 overflow-y-auto">
                            {policy.content}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}

              {policies.length === 0 && (
                <Card className="bg-slate-800/50 border-slate-700">
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <FileText className="w-12 h-12 text-slate-600 mb-4" />
                    <p className="text-slate-400">此用户组暂无安全策略</p>
                    <p className="text-slate-500 text-xs mt-1">创建策略来控制 AI 的行为和安全限制</p>
                    <Button
                      onClick={openCreatePolicy}
                      className="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      创建第一个策略
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ═══════════════════════════════════════════════════════════════════
          GROUP CREATE / EDIT DIALOG
      ═══════════════════════════════════════════════════════════════════ */}
      <Dialog open={groupDialogOpen} onOpenChange={setGroupDialogOpen}>
        <DialogContent className="bg-slate-800 border-slate-700 max-w-lg w-[calc(100%-2rem)] max-h-[85vh]">
          <DialogHeader>
            <DialogTitle className="text-white">
              {groupEditId ? '编辑用户组' : '创建用户组'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto max-h-[55vh] pr-1">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">
                用户组名称 <span className="text-red-400">*</span>
              </Label>
              <Input
                value={groupForm.name}
                onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                placeholder="例如: default-users"
                className="bg-slate-900/50 border-slate-600 text-white"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">描述</Label>
              <Input
                value={groupForm.description}
                onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
                placeholder="用户组的简要描述"
                className="bg-slate-900/50 border-slate-600 text-white"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">系统提示词 (System Prompt)</Label>
              <Textarea
                value={groupForm.systemPrompt}
                onChange={(e) => setGroupForm({ ...groupForm, systemPrompt: e.target.value })}
                placeholder="此组的默认系统提示词，将附加到用户请求中..."
                className="bg-slate-900/50 border-slate-600 text-white min-h-[120px] resize-y font-mono text-sm"
              />
              <p className="text-xs text-slate-500">此提示词将作为该组所有请求的系统消息基础</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">优先级</Label>
              <Input
                type="number"
                value={groupForm.priority}
                onChange={(e) => setGroupForm({ ...groupForm, priority: parseInt(e.target.value) || 0 })}
                placeholder="0"
                className="bg-slate-900/50 border-slate-600 text-white w-32"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">Token 日限额</Label>
              <Input
                type="number"
                value={groupForm.tokenLimitDaily}
                onChange={(e) => setGroupForm({ ...groupForm, tokenLimitDaily: parseInt(e.target.value) || 0 })}
                placeholder="0"
                className="bg-slate-900/50 border-slate-600 text-white w-48"
              />
              <p className="text-xs text-slate-500">组内全部密钥的每日 token 用量上限（输入+输出，按 UTC 日重置），0 = 不限</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">Token 总量限额</Label>
              <Input
                type="number"
                value={groupForm.tokenLimitTotal}
                onChange={(e) => setGroupForm({ ...groupForm, tokenLimitTotal: parseInt(e.target.value) || 0 })}
                placeholder="0"
                className="bg-slate-900/50 border-slate-600 text-white w-48"
              />
              <p className="text-xs text-slate-500">组内全部密钥的历史 token 用量上限，0 = 不限</p>
              <p className="text-xs text-slate-500">数值越大优先级越高，默认为 0</p>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                checked={groupForm.isActive}
                onCheckedChange={(v) => setGroupForm({ ...groupForm, isActive: v })}
                className="data-[state=checked]:bg-emerald-600"
              />
              <Label className="text-sm text-slate-300">启用用户组</Label>
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="ghost"
              onClick={() => setGroupDialogOpen(false)}
              className="text-slate-400 w-full sm:w-auto"
              disabled={saving}
            >
              取消
            </Button>
            <Button
              onClick={handleSaveGroup}
              disabled={saving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white w-full sm:w-auto"
            >
              {saving ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {groupEditId ? '保存中...' : '创建中...'}
                </div>
              ) : (
                groupEditId ? '保存' : '创建'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════
          GROUP DELETE CONFIRMATION
      ═══════════════════════════════════════════════════════════════════ */}
      <AlertDialog open={deleteGroupDialogOpen} onOpenChange={setDeleteGroupDialogOpen}>
        <AlertDialogContent className="bg-slate-800 border-slate-700">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">确认删除用户组</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              删除此用户组将同时删除其所有安全策略，并解除与 API 密钥的关联。此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600 hover:text-white">
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteGroup}
              className="bg-red-600 hover:bg-red-700 text-white border-red-600"
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ═══════════════════════════════════════════════════════════════════
          POLICY CREATE / EDIT DIALOG
      ═══════════════════════════════════════════════════════════════════ */}
      <Dialog open={policyDialogOpen} onOpenChange={setPolicyDialogOpen}>
        <DialogContent className="bg-slate-800 border-slate-700 max-w-lg w-[calc(100%-2rem)] max-h-[85vh]">
          <DialogHeader>
            <DialogTitle className="text-white">
              {policyEditId ? '编辑安全策略' : '创建安全策略'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto max-h-[55vh] pr-1">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">
                策略名称 <span className="text-red-400">*</span>
              </Label>
              <Input
                value={policyForm.name}
                onChange={(e) => setPolicyForm({ ...policyForm, name: e.target.value })}
                placeholder="例如: no-harmful-content"
                className="bg-slate-900/50 border-slate-600 text-white"
              />
            </div>

            {/* Group selector (only when creating) */}
            {!policyEditId && (
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-300">
                  所属用户组 <span className="text-red-400">*</span>
                </Label>
                <Select
                  value={policyForm.groupId}
                  onValueChange={(v) => setPolicyForm({ ...policyForm, groupId: v })}
                >
                  <SelectTrigger className="bg-slate-900/50 border-slate-600 text-white">
                    <SelectValue placeholder="选择用户组..." />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    {groups.map((g) => (
                      <SelectItem
                        key={g.id}
                        value={g.id}
                        className="text-slate-300 focus:text-white focus:bg-slate-700"
                      >
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">
                策略类型 <span className="text-red-400">*</span>
              </Label>
              <Select
                value={policyForm.type}
                onValueChange={(v) => setPolicyForm({ ...policyForm, type: v as PolicyType })}
              >
                <SelectTrigger className="bg-slate-900/50 border-slate-600 text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-700">
                  {(Object.entries(POLICY_TYPE_INFO) as [PolicyType, typeof POLICY_TYPE_INFO[PolicyType]][]).map(
                    ([key, info]) => (
                      <SelectItem
                        key={key}
                        value={key}
                        className="text-slate-300 focus:text-white focus:bg-slate-700"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className={`text-[10px] px-1 py-0 ${info.color}`}>
                            {info.label}
                          </Badge>
                          <span className="text-xs text-slate-400">{info.description}</span>
                        </div>
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">
                策略内容 <span className="text-red-400">*</span>
              </Label>
              <Textarea
                value={policyForm.content}
                onChange={(e) => setPolicyForm({ ...policyForm, content: e.target.value })}
                placeholder="在此输入策略内容..."
                className="bg-slate-900/50 border-slate-600 text-white min-h-[120px] resize-y font-mono text-sm"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">优先级</Label>
              <Input
                type="number"
                value={policyForm.priority}
                onChange={(e) => setPolicyForm({ ...policyForm, priority: parseInt(e.target.value) || 0 })}
                placeholder="0"
                className="bg-slate-900/50 border-slate-600 text-white w-32"
              />
              <p className="text-xs text-slate-500">同类型策略中，数值越大越优先应用</p>
            </div>

            <div className="flex items-center gap-3">
              <Switch
                checked={policyForm.isActive}
                onCheckedChange={(v) => setPolicyForm({ ...policyForm, isActive: v })}
                className="data-[state=checked]:bg-emerald-600"
              />
              <Label className="text-sm text-slate-300">启用策略</Label>
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="ghost"
              onClick={() => setPolicyDialogOpen(false)}
              className="text-slate-400 w-full sm:w-auto"
              disabled={policySaving}
            >
              取消
            </Button>
            <Button
              onClick={handleSavePolicy}
              disabled={policySaving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white w-full sm:w-auto"
            >
              {policySaving ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {policyEditId ? '保存中...' : '创建中...'}
                </div>
              ) : (
                policyEditId ? '保存' : '创建'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════
          POLICY DELETE CONFIRMATION
      ═══════════════════════════════════════════════════════════════════ */}
      <AlertDialog open={deletePolicyDialogOpen} onOpenChange={setDeletePolicyDialogOpen}>
        <AlertDialogContent className="bg-slate-800 border-slate-700">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">确认删除安全策略</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              删除此安全策略后，该策略将不再应用于关联用户组的请求。此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600 hover:text-white">
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeletePolicy}
              className="bg-red-600 hover:bg-red-700 text-white border-red-600"
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
