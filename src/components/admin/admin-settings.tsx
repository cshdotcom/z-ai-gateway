'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useApi, useAuth } from './auth-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
  User,
  Shield,
  Palette,
  Plus,
  Trash2,
  Edit,
  CheckCircle,
  XCircle,
  Save,
  Eye,
  RefreshCw,
  Globe,
} from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────

interface SubAdmin {
  id: string;
  username: string;
  role: string;
  isActive: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

interface BrandingData {
  id?: string;
  siteName: string;
  logoUrl: string;
  primaryColor: string;
  description: string;
  customCss: string;
}

const COLOR_OPTIONS = [
  { value: 'emerald', label: '翡翠绿', class: 'bg-emerald-500' },
  { value: 'blue', label: '天际蓝', class: 'bg-blue-500' },
  { value: 'purple', label: '星空紫', class: 'bg-purple-500' },
  { value: 'amber', label: '琥珀金', class: 'bg-amber-500' },
  { value: 'rose', label: '玫瑰红', class: 'bg-rose-500' },
  { value: 'teal', label: '湖光青', class: 'bg-teal-500' },
];

const ROLE_LABELS: Record<string, { label: string; color: string }> = {
  admin: { label: '主管理员', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  sub_admin: { label: '子管理员', color: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
  viewer: { label: '只读用户', color: 'bg-slate-500/10 text-slate-400 border-slate-500/20' },
};

// ─── Component ───────────────────────────────────────────────────────────────

export default function AdminSettings() {
  const { request } = useApi();
  const { admin } = useAuth();
  const isMainAdmin = admin?.role === 'admin' || admin?.role === 'superadmin';

  // ── Account State ──
  const [usernameForm, setUsernameForm] = useState('');
  const [passwordForm, setPasswordForm] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountMessage, setAccountMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // ── Sub-admins State ──
  const [subAdmins, setSubAdmins] = useState<SubAdmin[]>([]);
  const [subAdminsLoading, setSubAdminsLoading] = useState(true);
  const [subAdminDialogOpen, setSubAdminDialogOpen] = useState(false);
  const [subAdminEditId, setSubAdminEditId] = useState<string | null>(null);
  const [subAdminForm, setSubAdminForm] = useState({ username: '', password: '', role: 'sub_admin' });
  const [subAdminSaving, setSubAdminSaving] = useState(false);
  const [deleteSubAdminDialogOpen, setDeleteSubAdminDialogOpen] = useState(false);
  const [deleteSubAdminId, setDeleteSubAdminId] = useState<string | null>(null);

  // ── Branding State ──
  const [branding, setBranding] = useState<BrandingData>({
    siteName: '',
    logoUrl: '',
    primaryColor: 'emerald',
    description: '',
    customCss: '',
  });
  const [brandingLoading, setBrandingLoading] = useState(true);
  const [brandingSaving, setBrandingSaving] = useState(false);
  const [brandingMessage, setBrandingMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // ── Load Data ──
  useEffect(() => {
    if (admin) {
      setUsernameForm(admin.username);
    }
  }, [admin]);

  const loadSubAdmins = useCallback(async () => {
    if (!isMainAdmin) return;
    try {
      const res = await request('/api/admin/admins');
      if (res.ok) {
        const data = await res.json();
        setSubAdmins(data.admins || []);
      }
    } catch (err) {
      console.error('Load sub-admins error:', err);
    } finally {
      setSubAdminsLoading(false);
    }
  }, [request, isMainAdmin]);

  const loadBranding = useCallback(async () => {
    try {
      const res = await request('/api/admin/branding');
      if (res.ok) {
        const data = await res.json();
        if (data.branding) {
          setBranding({
            siteName: data.branding.siteName || '',
            logoUrl: data.branding.logoUrl || '',
            primaryColor: data.branding.primaryColor || 'emerald',
            description: data.branding.description || '',
            customCss: data.branding.customCss || '',
          });
        }
      }
    } catch (err) {
      console.error('Load branding error:', err);
    } finally {
      setBrandingLoading(false);
    }
  }, [request]);

  useEffect(() => {
    loadSubAdmins();
    loadBranding();
  }, [loadSubAdmins, loadBranding]);

  // ── Account Handlers ──
  const handleSaveUsername = async () => {
    if (!usernameForm.trim() || usernameForm.trim().length < 3) {
      setAccountMessage({ type: 'error', text: '用户名至少3个字符' });
      return;
    }
    if (usernameForm === admin?.username) {
      setAccountMessage({ type: 'error', text: '用户名未更改' });
      return;
    }
    setAccountSaving(true);
    setAccountMessage(null);
    try {
      const res = await request('/api/admin/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ oldPassword: passwordForm.oldPassword, newUsername: usernameForm.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setAccountMessage({ type: 'success', text: '用户名已更新' });
        // Update localStorage
        if (data.token) {
          localStorage.setItem('admin_token', data.token);
        }
        if (data.admin) {
          localStorage.setItem('admin_user', JSON.stringify(data.admin));
        }
        setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
      } else {
        setAccountMessage({ type: 'error', text: data.error || '更新失败' });
      }
    } catch {
      setAccountMessage({ type: 'error', text: '网络错误' });
    } finally {
      setAccountSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (!passwordForm.oldPassword) {
      setAccountMessage({ type: 'error', text: '请输入旧密码' });
      return;
    }
    if (!passwordForm.newPassword || passwordForm.newPassword.length < 6) {
      setAccountMessage({ type: 'error', text: '新密码至少6个字符' });
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setAccountMessage({ type: 'error', text: '两次输入的新密码不一致' });
      return;
    }
    setAccountSaving(true);
    setAccountMessage(null);
    try {
      const res = await request('/api/admin/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ oldPassword: passwordForm.oldPassword, newPassword: passwordForm.newPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setAccountMessage({ type: 'success', text: '密码已更新' });
        if (data.token) {
          localStorage.setItem('admin_token', data.token);
        }
        if (data.admin) {
          localStorage.setItem('admin_user', JSON.stringify(data.admin));
        }
        setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
      } else {
        setAccountMessage({ type: 'error', text: data.error || '更新失败' });
      }
    } catch {
      setAccountMessage({ type: 'error', text: '网络错误' });
    } finally {
      setAccountSaving(false);
    }
  };

  // ── Sub-admin Handlers ──
  const openCreateSubAdmin = () => {
    setSubAdminEditId(null);
    setSubAdminForm({ username: '', password: '', role: 'sub_admin' });
    setSubAdminDialogOpen(true);
  };

  const openEditSubAdmin = (item: SubAdmin) => {
    setSubAdminEditId(item.id);
    setSubAdminForm({ username: item.username, password: '', role: item.role });
    setSubAdminDialogOpen(true);
  };

  const handleSaveSubAdmin = async () => {
    if (!subAdminForm.username.trim()) {
      alert('请输入用户名');
      return;
    }
    if (!subAdminEditId && !subAdminForm.password) {
      alert('请输入密码');
      return;
    }
    if (subAdminForm.password && subAdminForm.password.length < 6) {
      alert('密码至少6个字符');
      return;
    }
    setSubAdminSaving(true);
    try {
      if (subAdminEditId) {
        const body: { username?: string; password?: string; role?: string } = { role: subAdminForm.role };
        if (subAdminForm.username.trim()) body.username = subAdminForm.username.trim();
        if (subAdminForm.password) body.password = subAdminForm.password;
        const res = await request(`/api/admin/admins/${subAdminEditId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data.error || '更新失败');
          return;
        }
      } else {
        const res = await request('/api/admin/admins', {
          method: 'POST',
          body: JSON.stringify(subAdminForm),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data.error || '创建失败');
          return;
        }
      }
      setSubAdminDialogOpen(false);
      loadSubAdmins();
    } catch (err) {
      console.error('Save sub-admin error:', err);
    } finally {
      setSubAdminSaving(false);
    }
  };

  const handleDeleteSubAdmin = async () => {
    if (!deleteSubAdminId) return;
    try {
      await request(`/api/admin/admins/${deleteSubAdminId}`, { method: 'DELETE' });
      setDeleteSubAdminDialogOpen(false);
      setDeleteSubAdminId(null);
      loadSubAdmins();
    } catch (err) {
      console.error('Delete sub-admin error:', err);
    }
  };

  const toggleSubAdminActive = async (item: SubAdmin) => {
    try {
      await request(`/api/admin/admins/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      loadSubAdmins();
    } catch (err) {
      console.error('Toggle sub-admin active error:', err);
    }
  };

  // ── Branding Handlers ──
  const handleSaveBranding = async () => {
    setBrandingSaving(true);
    setBrandingMessage(null);
    try {
      const res = await request('/api/admin/branding', {
        method: 'PUT',
        body: JSON.stringify(branding),
      });
      if (res.ok) {
        setBrandingMessage({ type: 'success', text: '品牌设置已保存' });
      } else {
        const data = await res.json();
        setBrandingMessage({ type: 'error', text: data.error || '保存失败' });
      }
    } catch {
      setBrandingMessage({ type: 'error', text: '网络错误' });
    } finally {
      setBrandingSaving(false);
    }
  };

  // ─── Render ──
  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-white">系统设置</h2>
        <p className="text-slate-400 mt-1 text-sm">管理账号、子用户和品牌化设置</p>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="account" className="w-full">
        <TabsList className="bg-slate-800/50 border border-slate-700 w-fit">
          <TabsTrigger
            value="account"
            className="data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400 data-[state=active]:border-emerald-500/20 text-slate-400 px-3 md:px-4"
          >
            <User className="w-4 h-4 mr-1.5" />
            账号设置
          </TabsTrigger>
          {isMainAdmin && (
            <TabsTrigger
              value="sub-admins"
              className="data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400 data-[state=active]:border-emerald-500/20 text-slate-400 px-3 md:px-4"
            >
              <Shield className="w-4 h-4 mr-1.5" />
              <span className="hidden sm:inline">子用户管理</span>
              <span className="sm:hidden">子用户</span>
            </TabsTrigger>
          )}
          <TabsTrigger
            value="branding"
            className="data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400 data-[state=active]:border-emerald-500/20 text-slate-400 px-3 md:px-4"
          >
            <Palette className="w-4 h-4 mr-1.5" />
            <span className="hidden sm:inline">品牌化</span>
            <span className="sm:hidden">品牌</span>
          </TabsTrigger>
        </TabsList>

        {/* ═══════════════════════════════════════════════════════════════════
            ACCOUNT SETTINGS TAB
        ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="account" className="space-y-4">
          {/* Current Account Info */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader className="p-3 md:p-6">
              <CardTitle className="text-white flex items-center gap-2">
                <User className="w-5 h-5 text-emerald-400" />
                当前账号
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
                <div>
                  <span className="text-slate-500 text-xs">用户名</span>
                  <p className="text-slate-300 text-sm font-medium mt-0.5">{admin?.username || '-'}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">角色</span>
                  <div className="mt-0.5">
                    <Badge variant="outline" className={`text-xs ${ROLE_LABELS[admin?.role || 'admin']?.color || ROLE_LABELS.admin.color}`}>
                      {ROLE_LABELS[admin?.role || 'admin']?.label || admin?.role}
                    </Badge>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">状态</span>
                  <div className="mt-0.5">
                    <Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                      <CheckCircle className="w-3 h-3 mr-0.5" />
                      活跃
                    </Badge>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Change Username */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader className="p-3 md:p-6">
              <CardTitle className="text-white flex items-center gap-2">
                <User className="w-5 h-5 text-emerald-400" />
                修改用户名
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0 space-y-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-300">新用户名</Label>
                <Input
                  value={usernameForm}
                  onChange={(e) => setUsernameForm(e.target.value)}
                  placeholder="输入新用户名"
                  className="bg-slate-900/50 border-slate-600 text-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-300">当前密码 (验证身份)</Label>
                <Input
                  type="password"
                  value={passwordForm.oldPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                  placeholder="输入当前密码"
                  className="bg-slate-900/50 border-slate-600 text-white"
                />
              </div>
              <Button
                onClick={handleSaveUsername}
                disabled={accountSaving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {accountSaving ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    保存中...
                  </div>
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-1" />
                    保存用户名
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* Change Password */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader className="p-3 md:p-6">
              <CardTitle className="text-white flex items-center gap-2">
                <Shield className="w-5 h-5 text-emerald-400" />
                修改密码
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0 space-y-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-300">旧密码</Label>
                <Input
                  type="password"
                  value={passwordForm.oldPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                  placeholder="输入旧密码"
                  className="bg-slate-900/50 border-slate-600 text-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-300">新密码</Label>
                <Input
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                  placeholder="输入新密码 (至少6位)"
                  className="bg-slate-900/50 border-slate-600 text-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-300">确认新密码</Label>
                <Input
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                  placeholder="再次输入新密码"
                  className="bg-slate-900/50 border-slate-600 text-white"
                />
              </div>
              <Button
                onClick={handleChangePassword}
                disabled={accountSaving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {accountSaving ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    保存中...
                  </div>
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-1" />
                    修改密码
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* Account Message */}
          {accountMessage && (
            <div className={`text-sm p-3 rounded-lg ${
              accountMessage.type === 'success'
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                : 'bg-red-500/10 text-red-400 border border-red-500/20'
            }`}>
              {accountMessage.text}
            </div>
          )}
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            SUB-USER MANAGEMENT TAB
        ═══════════════════════════════════════════════════════════════════ */}
        {isMainAdmin && (
          <TabsContent value="sub-admins" className="space-y-4">
            {/* Top action bar */}
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">
                共 <span className="text-slate-300 font-medium">{subAdmins.length}</span> 个管理员账户
              </p>
              <div className="flex items-center gap-2">
                <Button
                  onClick={loadSubAdmins}
                  variant="ghost"
                  className="text-slate-400 hover:text-white"
                  size="sm"
                >
                  <RefreshCw className="w-4 h-4" />
                </Button>
                <Button
                  onClick={openCreateSubAdmin}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm"
                >
                  <Plus className="w-4 h-4 mr-1 md:mr-2" />
                  <span className="hidden sm:inline">创建子用户</span>
                  <span className="sm:hidden">创建</span>
                </Button>
              </div>
            </div>

            {/* Loading */}
            {subAdminsLoading ? (
              <div className="flex items-center justify-center py-12 text-slate-400">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                  加载中...
                </div>
              </div>
            ) : (
              <div className="grid gap-3 md:gap-4">
                {subAdmins.map((item) => {
                  const roleInfo = ROLE_LABELS[item.role] || ROLE_LABELS.viewer;
                  return (
                    <Card
                      key={item.id}
                      className={`bg-slate-800/50 border ${
                        item.isActive ? 'border-slate-700 hover:border-slate-600' : 'border-red-500/30 opacity-70'
                      } transition-colors`}
                    >
                      <CardHeader className="pb-2 md:pb-3 p-3 md:p-6">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 md:gap-3 min-w-0">
                            <div className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-slate-700/50 flex items-center justify-center shrink-0">
                              {(item.role === 'admin' || item.role === 'superadmin') ? (
                                <Shield className="w-4 h-4 md:w-5 md:h-5 text-emerald-400" />
                              ) : (
                                <User className="w-4 h-4 md:w-5 md:h-5 text-slate-400" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <CardTitle className="text-white text-base md:text-lg">{item.username}</CardTitle>
                                <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${roleInfo.color}`}>
                                  {roleInfo.label}
                                </Badge>
                                {item.isActive ? (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                                    <CheckCircle className="w-3 h-3 mr-0.5" />
                                    活跃
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-red-500/10 text-red-400 border-red-500/20">
                                    <XCircle className="w-3 h-3 mr-0.5" />
                                    停用
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                创建于 {new Date(item.createdAt).toLocaleString('zh-CN')}
                              </p>
                            </div>
                          </div>
                          {item.role !== 'admin' && (
                            <div className="flex items-center gap-1 md:gap-2 shrink-0">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={item.isActive}
                                onClick={() => toggleSubAdminActive(item)}
                                className="flex items-center h-9 w-9 md:h-8 md:w-8 justify-center rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                                title={item.isActive ? '停用' : '启用'}
                              >
                                <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent transition-colors ${item.isActive ? 'bg-emerald-600' : 'bg-slate-700'}`}>
                                  <span className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-lg ring-0 transition-transform ${item.isActive ? 'translate-x-4' : 'translate-x-0'}`} />
                                </span>
                              </button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditSubAdmin(item)}
                                className="text-slate-400 hover:text-white h-9 w-9 md:h-8 md:w-8 p-0"
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setDeleteSubAdminId(item.id);
                                  setDeleteSubAdminDialogOpen(true);
                                }}
                                className="text-slate-400 hover:text-red-400 h-9 w-9 md:h-8 md:w-8 p-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          )}
                        </div>
                      </CardHeader>
                    </Card>
                  );
                })}

                {subAdmins.length === 0 && (
                  <Card className="bg-slate-800/50 border-slate-700">
                    <CardContent className="flex flex-col items-center justify-center py-12">
                      <Shield className="w-12 h-12 text-slate-600 mb-4" />
                      <p className="text-slate-400">暂无子用户</p>
                      <p className="text-slate-500 text-xs mt-1">创建子管理员来分担管理任务</p>
                      <Button
                        onClick={openCreateSubAdmin}
                        className="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        创建第一个子用户
                      </Button>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </TabsContent>
        )}

        {/* ═══════════════════════════════════════════════════════════════════
            BRANDING TAB
        ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="branding" className="space-y-4">
          {brandingLoading ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                加载中...
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
                {/* Branding Form */}
                <Card className="bg-slate-800/50 border-slate-700">
                  <CardHeader className="p-3 md:p-6">
                    <CardTitle className="text-white flex items-center gap-2">
                      <Palette className="w-5 h-5 text-emerald-400" />
                      品牌设置
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 pt-0 md:p-6 md:pt-0 space-y-4">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-slate-300">站点名称</Label>
                      <Input
                        value={branding.siteName}
                        onChange={(e) => setBranding({ ...branding, siteName: e.target.value })}
                        placeholder="例如: Z AI Gateway"
                        className="bg-slate-900/50 border-slate-600 text-white"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-slate-300">Logo URL</Label>
                      <Input
                        value={branding.logoUrl}
                        onChange={(e) => setBranding({ ...branding, logoUrl: e.target.value })}
                        placeholder="https://example.com/logo.png"
                        className="bg-slate-900/50 border-slate-600 text-white"
                      />
                      <p className="text-xs text-slate-500">留空则使用默认图标</p>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-slate-300">主题色</Label>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {COLOR_OPTIONS.map((color) => (
                          <button
                            key={color.value}
                            onClick={() => setBranding({ ...branding, primaryColor: color.value })}
                            className={`flex items-center gap-2 p-2 rounded-lg border transition-colors ${
                              branding.primaryColor === color.value
                                ? 'border-emerald-500 bg-slate-700'
                                : 'border-slate-700 hover:border-slate-600'
                            }`}
                          >
                            <div className={`w-4 h-4 rounded-full ${color.class} shrink-0`} />
                            <span className="text-xs text-slate-300">{color.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-slate-300">站点描述</Label>
                      <Textarea
                        value={branding.description}
                        onChange={(e) => setBranding({ ...branding, description: e.target.value })}
                        placeholder="例如: OpenAI API 兼容网关管理系统"
                        className="bg-slate-900/50 border-slate-600 text-white min-h-[80px] resize-y"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-slate-300">自定义 CSS</Label>
                      <Textarea
                        value={branding.customCss}
                        onChange={(e) => setBranding({ ...branding, customCss: e.target.value })}
                        placeholder="/* 自定义样式 */&#10;.custom-class { ... }"
                        className="bg-slate-900/50 border-slate-600 text-white min-h-[100px] resize-y font-mono text-sm"
                      />
                      <p className="text-xs text-slate-500">高级选项，谨慎使用</p>
                    </div>

                    {brandingMessage && (
                      <div className={`text-sm p-3 rounded-lg ${
                        brandingMessage.type === 'success'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : 'bg-red-500/10 text-red-400 border border-red-500/20'
                      }`}>
                        {brandingMessage.text}
                      </div>
                    )}

                    <Button
                      onClick={handleSaveBranding}
                      disabled={brandingSaving}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white w-full sm:w-auto"
                    >
                      {brandingSaving ? (
                        <div className="flex items-center gap-2">
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          保存中...
                        </div>
                      ) : (
                        <>
                          <Save className="w-4 h-4 mr-1" />
                          保存品牌设置
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>

                {/* Live Preview */}
                <Card className="bg-slate-800/50 border-slate-700">
                  <CardHeader className="p-3 md:p-6">
                    <CardTitle className="text-white flex items-center gap-2">
                      <Eye className="w-5 h-5 text-emerald-400" />
                      实时预览
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
                    <div className="bg-slate-900 rounded-xl border border-slate-700 overflow-hidden">
                      {/* Preview: Login page mock */}
                      <div className="p-6 flex flex-col items-center">
                        <div className="mb-4">
                          {branding.logoUrl ? (
                            <img
                              src={branding.logoUrl}
                              alt="Logo"
                              className="w-16 h-16 rounded-2xl object-contain"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br flex items-center justify-center shadow-lg ${
                              branding.primaryColor === 'blue' ? 'from-blue-500 to-cyan-600 shadow-blue-500/20' :
                              branding.primaryColor === 'purple' ? 'from-purple-500 to-violet-600 shadow-purple-500/20' :
                              branding.primaryColor === 'amber' ? 'from-amber-500 to-orange-600 shadow-amber-500/20' :
                              branding.primaryColor === 'rose' ? 'from-rose-500 to-pink-600 shadow-rose-500/20' :
                              branding.primaryColor === 'teal' ? 'from-teal-500 to-cyan-600 shadow-teal-500/20' :
                              'from-emerald-500 to-teal-600 shadow-emerald-500/20'
                            }`}>
                              <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                              </svg>
                            </div>
                          )}
                        </div>
                        <h3 className="text-lg font-bold text-white">
                          {branding.siteName || 'Z AI Gateway'}
                        </h3>
                        <p className="text-slate-400 text-sm mt-1 text-center">
                          {branding.description || 'OpenAI API 兼容网关管理系统'}
                        </p>
                        <div className="w-full mt-4 space-y-3">
                          <div className="bg-slate-800/50 rounded-lg px-3 py-2.5 border border-slate-700">
                            <span className="text-slate-500 text-xs">用户名</span>
                          </div>
                          <div className="bg-slate-800/50 rounded-lg px-3 py-2.5 border border-slate-700">
                            <span className="text-slate-500 text-xs">密码</span>
                          </div>
                          <button className={`w-full py-2.5 rounded-lg text-white text-sm font-medium ${
                            branding.primaryColor === 'blue' ? 'bg-blue-600' :
                            branding.primaryColor === 'purple' ? 'bg-purple-600' :
                            branding.primaryColor === 'amber' ? 'bg-amber-600' :
                            branding.primaryColor === 'rose' ? 'bg-rose-600' :
                            branding.primaryColor === 'teal' ? 'bg-teal-600' :
                            'bg-emerald-600'
                          }`}>
                            登录
                          </button>
                        </div>
                      </div>

                      {/* Preview: Sidebar mock */}
                      <div className="border-t border-slate-700">
                        <div className="p-3 border-b border-slate-800">
                          <div className="flex items-center gap-2">
                            <div className={`w-6 h-6 rounded-md bg-gradient-to-br flex items-center justify-center ${
                              branding.primaryColor === 'blue' ? 'from-blue-500 to-cyan-600' :
                              branding.primaryColor === 'purple' ? 'from-purple-500 to-violet-600' :
                              branding.primaryColor === 'amber' ? 'from-amber-500 to-orange-600' :
                              branding.primaryColor === 'rose' ? 'from-rose-500 to-pink-600' :
                              branding.primaryColor === 'teal' ? 'from-teal-500 to-cyan-600' :
                              'from-emerald-500 to-teal-600'
                            }`}>
                              <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                              </svg>
                            </div>
                            <span className="text-xs font-bold text-white truncate">
                              {branding.siteName || 'Z AI Gateway'}
                            </span>
                          </div>
                        </div>
                        <div className="p-2 space-y-1">
                          {['仪表盘', 'SDK 配置', 'API 密钥'].map((label, i) => (
                            <div key={i} className={`flex items-center gap-2 px-2 py-1.5 rounded text-xs ${
                              i === 0 ? (
                                branding.primaryColor === 'blue' ? 'bg-blue-500/10 text-blue-400' :
                                branding.primaryColor === 'purple' ? 'bg-purple-500/10 text-purple-400' :
                                branding.primaryColor === 'amber' ? 'bg-amber-500/10 text-amber-400' :
                                branding.primaryColor === 'rose' ? 'bg-rose-500/10 text-rose-400' :
                                branding.primaryColor === 'teal' ? 'bg-teal-500/10 text-teal-400' :
                                'bg-emerald-500/10 text-emerald-400'
                              ) : 'text-slate-500'
                            }`}>
                              <Globe className="w-3 h-3 shrink-0" />
                              {label}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Color preview */}
                    <div className="mt-4">
                      <p className="text-xs text-slate-500 mb-2">主题色预览</p>
                      <div className="flex items-center gap-2">
                        {COLOR_OPTIONS.map((color) => (
                          <div
                            key={color.value}
                            className={`w-8 h-8 rounded-lg ${color.class} ${
                              branding.primaryColor === color.value ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-800' : ''
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>

      {/* ═══════════════════════════════════════════════════════════════════
          SUB-ADMIN CREATE / EDIT DIALOG
      ═══════════════════════════════════════════════════════════════════ */}
      <Dialog open={subAdminDialogOpen} onOpenChange={setSubAdminDialogOpen}>
        <DialogContent className="bg-slate-800 border-slate-700 max-w-lg w-[calc(100%-2rem)] max-h-[85vh]">
          <DialogHeader>
            <DialogTitle className="text-white">
              {subAdminEditId ? '编辑子用户' : '创建子用户'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto max-h-[55vh] pr-1">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">
                用户名 <span className="text-red-400">*</span>
              </Label>
              <Input
                value={subAdminForm.username}
                onChange={(e) => setSubAdminForm({ ...subAdminForm, username: e.target.value })}
                placeholder="输入用户名 (至少3位)"
                className="bg-slate-900/50 border-slate-600 text-white"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">
                {subAdminEditId ? '新密码 (留空不修改)' : '密码'} {!subAdminEditId && <span className="text-red-400">*</span>}
              </Label>
              <Input
                type="password"
                value={subAdminForm.password}
                onChange={(e) => setSubAdminForm({ ...subAdminForm, password: e.target.value })}
                placeholder={subAdminEditId ? '留空不修改密码' : '输入密码 (至少6位)'}
                className="bg-slate-900/50 border-slate-600 text-white"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-300">角色</Label>
              <Select
                value={subAdminForm.role}
                onValueChange={(v) => setSubAdminForm({ ...subAdminForm, role: v })}
              >
                <SelectTrigger className="bg-slate-900/50 border-slate-600 text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-700">
                  <SelectItem value="sub_admin" className="text-slate-300 focus:text-white focus:bg-slate-700">
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-blue-400" />
                      <span>子管理员</span>
                      <span className="text-xs text-slate-500">- 可管理大部分功能</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="viewer" className="text-slate-300 focus:text-white focus:bg-slate-700">
                    <div className="flex items-center gap-2">
                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                      <span>只读用户</span>
                      <span className="text-xs text-slate-500">- 仅可查看数据</span>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="ghost"
              onClick={() => setSubAdminDialogOpen(false)}
              className="text-slate-400 w-full sm:w-auto"
              disabled={subAdminSaving}
            >
              取消
            </Button>
            <Button
              onClick={handleSaveSubAdmin}
              disabled={subAdminSaving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white w-full sm:w-auto"
            >
              {subAdminSaving ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {subAdminEditId ? '保存中...' : '创建中...'}
                </div>
              ) : (
                subAdminEditId ? '保存' : '创建'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════
          SUB-ADMIN DELETE CONFIRMATION
      ═══════════════════════════════════════════════════════════════════ */}
      <AlertDialog open={deleteSubAdminDialogOpen} onOpenChange={setDeleteSubAdminDialogOpen}>
        <AlertDialogContent className="bg-slate-800 border-slate-700">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">确认删除子用户</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              删除此子用户后，该账户将无法登录。此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600 hover:text-white">
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteSubAdmin}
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
