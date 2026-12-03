'use client';

import React, { useEffect, useRef } from 'react';
import { useAuth } from './auth-provider';
import {
  LayoutDashboard,
  Settings,
  Key,
  FileText,
  LogOut,
  Zap,
  Menu,
  X,
  FlaskConical,
  BookOpen,
  Cpu,
  Users,
} from 'lucide-react';

type Page = 'dashboard' | 'sdk-configs' | 'api-keys' | 'user-groups' | 'admin-settings' | 'usage-logs' | 'api-tester' | 'api-docs' | 'model-check';

interface SidebarProps {
  currentPage: Page;
  onPageChange: (page: Page) => void;
  mobileOpen: boolean;
  onMobileOpen: () => void;
  onMobileClose: () => void;
}

const navItems: { id: Page; label: string; icon: React.ElementType; group?: string }[] = [
  { id: 'dashboard', label: '仪表盘', icon: LayoutDashboard, group: '管理' },
  { id: 'sdk-configs', label: 'SDK 配置', icon: Settings, group: '管理' },
  { id: 'api-keys', label: 'API 密钥', icon: Key, group: '管理' },
  { id: 'user-groups', label: '用户组 & 策略', icon: Users, group: '管理' },
  { id: 'admin-settings', label: '系统设置', icon: Settings, group: '管理' },
  { id: 'usage-logs', label: '使用日志', icon: FileText, group: '管理' },
  { id: 'model-check', label: '模型检测', icon: Cpu, group: '工具' },
  { id: 'api-tester', label: '在线测试', icon: FlaskConical, group: '工具' },
  { id: 'api-docs', label: 'API 文档', icon: BookOpen, group: '工具' },
];

function SidebarContent({ currentPage, onPageChange, onNavClick }: {
  currentPage: Page;
  onPageChange: (page: Page) => void;
  onNavClick?: () => void;
}) {
  const { admin, logout } = useAuth();

  return (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="p-4 md:p-6 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 shrink-0">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Z AI Gateway</h1>
            <p className="text-xs text-slate-500">OpenAI API 兼容</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 md:p-4 space-y-1 overflow-y-auto">
        {(() => {
          let lastGroup = '';
          return navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentPage === item.id;
            const showGroup = item.group !== lastGroup;
            lastGroup = item.group || '';
            return (
              <React.Fragment key={item.id}>
                {showGroup && (
                  <div className="text-xs font-semibold text-slate-600 uppercase tracking-wider px-4 pt-3 pb-1">
                    {item.group}
                  </div>
                )}
                <button
                  onClick={() => {
                    onPageChange(item.id);
                    onNavClick?.();
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {item.label}
                </button>
              </React.Fragment>
            );
          });
        })()}
      </nav>

      {/* User info */}
      <div className="p-3 md:p-4 border-t border-slate-800">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center shrink-0">
              <span className="text-xs font-bold text-slate-300">
                {admin?.username?.charAt(0).toUpperCase() || 'A'}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-300 truncate">{admin?.username || 'Admin'}</p>
              <p className="text-xs text-slate-500">{admin?.role || 'admin'}</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="p-2 text-slate-500 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors shrink-0"
            title="退出登录"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Sidebar({ currentPage, onPageChange, mobileOpen, onMobileOpen, onMobileClose }: SidebarProps) {
  const backdropRef = useRef<HTMLDivElement>(null);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileOpen) onMobileClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onMobileClose]);

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  return (
    <>
      {/* Mobile header bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-14 bg-slate-900 border-b border-slate-800 z-40 flex items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <h1 className="text-base font-bold text-white">Z AI Gateway</h1>
        </div>
        <button
          onClick={() => mobileOpen ? onMobileClose() : onMobileOpen()}
          className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          aria-label="打开菜单"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>

      {/* Desktop sidebar - always visible on md+ */}
      <aside className="hidden md:flex w-64 bg-slate-900 border-r border-slate-800 flex-col h-screen fixed left-0 top-0 z-30">
        <SidebarContent currentPage={currentPage} onPageChange={onPageChange} />
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          ref={backdropRef}
          className="md:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 transition-opacity"
          onClick={onMobileClose}
        />
      )}

      {/* Mobile drawer sidebar */}
      <aside
        className={`md:hidden fixed top-0 left-0 h-full w-72 bg-slate-900 border-r border-slate-800 z-50 transform transition-transform duration-300 ease-in-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
              <Zap className="w-4 h-4 text-white" />
            </div>
            <h1 className="text-base font-bold text-white">Z AI Gateway</h1>
          </div>
          <button
            onClick={onMobileClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            aria-label="关闭菜单"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <SidebarContent
          currentPage={currentPage}
          onPageChange={onPageChange}
          onNavClick={onMobileClose}
        />
      </aside>
    </>
  );
}

// Mobile top bar with hamburger button (used in main page)
export function MobileTopBar({ onMenuClick }: { onMenuClick: () => void }) {
  return (
    <div className="md:hidden fixed top-0 left-0 right-0 h-14 bg-slate-900 border-b border-slate-800 z-40 flex items-center justify-between px-4">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
          <Zap className="w-4 h-4 text-white" />
        </div>
        <h1 className="text-base font-bold text-white">Z AI Gateway</h1>
      </div>
      <button
        onClick={onMenuClick}
        className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
        aria-label="打开菜单"
      >
        <Menu className="w-5 h-5" />
      </button>
    </div>
  );
}
