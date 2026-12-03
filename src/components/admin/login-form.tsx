'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from './auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface BrandingData {
  siteName: string;
  logoUrl: string;
  primaryColor: string;
  description: string;
}

export default function LoginForm() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [branding, setBranding] = useState<BrandingData | null>(null);

  useEffect(() => {
    const loadBranding = async () => {
      try {
        const res = await fetch('/api/admin/branding/public');
        if (res.ok) {
          const data = await res.json();
          if (data.branding) {
            setBranding(data.branding);
          }
        }
      } catch {
        // Silently fail, use defaults
      }
    };
    loadBranding();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const success = await login(username, password);
    if (!success) {
      setError('用户名或密码错误');
    }
    setLoading(false);
  };

  const siteName = branding?.siteName || 'Z AI Gateway';
  const siteDescription = branding?.description || 'OpenAI API 兼容网关管理系统';
  const hasLogo = branding?.logoUrl && branding.logoUrl.trim() !== '';

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          {hasLogo ? (
            <div className="inline-flex items-center justify-center mb-4">
              <img
                src={branding!.logoUrl}
                alt={siteName}
                className="w-16 h-16 rounded-2xl object-contain"
                onError={(e) => {
                  // Fallback to SVG if image fails to load
                  (e.target as HTMLImageElement).style.display = 'none';
                  const parent = (e.target as HTMLImageElement).parentElement;
                  if (parent) {
                    parent.innerHTML = `
                      <div class="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                        <svg class="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                      </div>`;
                  }
                }}
              />
            </div>
          ) : (
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 mb-4 shadow-lg shadow-emerald-500/20">
              <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
          )}
          <h1 className="text-2xl font-bold text-white">{siteName}</h1>
          <p className="text-slate-400 mt-1">{siteDescription}</p>
        </div>
        <Card className="bg-slate-800/50 border-slate-700 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-white">登录</CardTitle>
            <CardDescription className="text-slate-400">请输入管理员账号和密码</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">用户名</label>
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="请输入用户名"
                  className="bg-slate-900/50 border-slate-600 text-white placeholder:text-slate-500"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">密码</label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  className="bg-slate-900/50 border-slate-600 text-white placeholder:text-slate-500"
                  required
                />
              </div>
              {error && (
                <div className="text-red-400 text-sm bg-red-400/10 p-3 rounded-lg">{error}</div>
              )}
              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white"
              >
                {loading ? '登录中...' : '登录'}
              </Button>
              <p className="text-xs text-slate-500 text-center mt-4">默认账号: admin / admin123</p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
