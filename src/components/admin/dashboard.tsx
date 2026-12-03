'use client';

import React, { useEffect, useState } from 'react';
import { useApi } from './auth-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Activity, Key, Server, TrendingUp, Zap, Clock } from 'lucide-react';

interface DashboardStats {
  totalApiKeys: number;
  activeApiKeys: number;
  totalSdkConfigs: number;
  todayRequests: number;
  yesterdayRequests: number;
  weekRequests: number;
  totalRequests: number;
  todayTokensIn: number;
  todayTokensOut: number;
}

interface DailyStat {
  date: string;
  count: number;
}

interface EndpointStat {
  endpoint: string;
  _count: { id: number };
}

export default function Dashboard() {
  const { request } = useApi();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [dailyStats, setDailyStats] = useState<DailyStat[]>([]);
  const [endpointStats, setEndpointStats] = useState<EndpointStat[]>([]);
  const [recentLogs, setRecentLogs] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const res = await request('/api/admin/dashboard');
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats);
        setDailyStats(data.dailyStats || []);
        setEndpointStats(data.endpointStats || []);
        setRecentLogs(data.recentLogs || []);
      }
    } catch (err) {
      console.error('Load dashboard error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400">加载中...</div>
      </div>
    );
  }

  const requestChange = stats?.yesterdayRequests
    ? (((stats?.todayRequests || 0) - stats.yesterdayRequests) / stats.yesterdayRequests * 100).toFixed(1)
    : '0';

  const statCards = [
    { title: 'API 密钥总数', value: stats?.totalApiKeys || 0, sub: `活跃: ${stats?.activeApiKeys || 0}`, icon: Key, color: 'emerald' },
    { title: '今日请求', value: stats?.todayRequests || 0, sub: `较昨日 ${Number(requestChange) >= 0 ? '+' : ''}${requestChange}%`, icon: Activity, color: 'blue' },
    { title: '今日 Token', value: ((stats?.todayTokensIn || 0) + (stats?.todayTokensOut || 0)).toLocaleString(), sub: `入: ${(stats?.todayTokensIn || 0).toLocaleString()} | 出: ${(stats?.todayTokensOut || 0).toLocaleString()}`, icon: Zap, color: 'amber' },
    { title: 'SDK 配置', value: stats?.totalSdkConfigs || 0, sub: `总请求: ${(stats?.totalRequests || 0).toLocaleString()}`, icon: Server, color: 'purple' },
  ];

  const colorMap: Record<string, string> = {
    emerald: 'from-emerald-500/10 to-teal-500/5 border-emerald-500/20',
    blue: 'from-blue-500/10 to-cyan-500/5 border-blue-500/20',
    amber: 'from-amber-500/10 to-orange-500/5 border-amber-500/20',
    purple: 'from-purple-500/10 to-violet-500/5 border-purple-500/20',
  };

  const iconColorMap: Record<string, string> = {
    emerald: 'text-emerald-400',
    blue: 'text-blue-400',
    amber: 'text-amber-400',
    purple: 'text-purple-400',
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-white">仪表盘</h2>
        <p className="text-slate-400 mt-1 text-sm">系统运行概况一览</p>
      </div>

      {/* Stat Cards - 2 cols on mobile, 4 on desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.title} className={`bg-gradient-to-br ${colorMap[card.color]} border`}>
              <CardHeader className="flex flex-row items-center justify-between pb-1 md:pb-2 p-3 md:p-6">
                <CardTitle className="text-xs md:text-sm font-medium text-slate-300">{card.title}</CardTitle>
                <Icon className={`w-4 h-4 md:w-5 md:h-5 ${iconColorMap[card.color]}`} />
              </CardHeader>
              <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
                <div className="text-lg md:text-2xl font-bold text-white">{card.value}</div>
                <p className="text-xs text-slate-400 mt-0.5 md:mt-1 truncate">{card.sub}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {/* Daily Stats */}
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader className="p-4 md:p-6">
            <CardTitle className="text-white flex items-center gap-2 text-sm md:text-base">
              <TrendingUp className="w-4 h-4 md:w-5 md:h-5 text-emerald-400" />
              近 7 天请求趋势
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
            {dailyStats.length > 0 ? (
              <div className="space-y-3">
                {dailyStats.map((item) => (
                  <div key={item.date} className="flex items-center gap-2 md:gap-3">
                    <span className="text-xs text-slate-400 w-16 md:w-24 shrink-0">{item.date || '今日'}</span>
                    <div className="flex-1 bg-slate-700 rounded-full h-3 md:h-4 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all"
                        style={{ width: `${Math.min(100, (item.count / Math.max(...dailyStats.map(d => d.count), 1)) * 100)}%` }}
                      />
                    </div>
                    <span className="text-xs text-slate-300 w-10 md:w-16 text-right">{item.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-500 text-sm">暂无数据</p>
            )}
          </CardContent>
        </Card>

        {/* Endpoint Distribution */}
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader className="p-4 md:p-6">
            <CardTitle className="text-white flex items-center gap-2 text-sm md:text-base">
              <Activity className="w-4 h-4 md:w-5 md:h-5 text-blue-400" />
              接口调用分布
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
            {endpointStats.length > 0 ? (
              <div className="space-y-3">
                {endpointStats.map((item) => (
                  <div key={item.endpoint} className="flex items-center justify-between gap-2">
                    <code className="text-xs md:text-sm text-emerald-400 bg-slate-700/50 px-2 py-1 rounded truncate">{item.endpoint}</code>
                    <span className="text-xs md:text-sm text-slate-300 shrink-0">{item._count.id} 次</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-500 text-sm">暂无数据</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Logs - Mobile: card list, Desktop: table */}
      <Card className="bg-slate-800/50 border-slate-700">
        <CardHeader className="p-4 md:p-6">
          <CardTitle className="text-white flex items-center gap-2 text-sm md:text-base">
            <Clock className="w-4 h-4 md:w-5 md:h-5 text-amber-400" />
            最近请求
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
          {recentLogs.length > 0 ? (
            <>
              {/* Desktop table view */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-700">
                      <th className="text-left text-slate-400 font-medium pb-3 pr-4">时间</th>
                      <th className="text-left text-slate-400 font-medium pb-3 pr-4">密钥</th>
                      <th className="text-left text-slate-400 font-medium pb-3 pr-4">接口</th>
                      <th className="text-left text-slate-400 font-medium pb-3 pr-4">模型</th>
                      <th className="text-left text-slate-400 font-medium pb-3 pr-4">Token</th>
                      <th className="text-left text-slate-400 font-medium pb-3 pr-4">耗时</th>
                      <th className="text-left text-slate-400 font-medium pb-3">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentLogs.map((log: Record<string, unknown>) => (
                      <tr key={log.id as string} className="border-b border-slate-700/50">
                        <td className="py-2 pr-4 text-slate-300 text-xs">{new Date(log.createdAt as string).toLocaleString('zh-CN')}</td>
                        <td className="py-2 pr-4 text-slate-300">{((log.apiKey as Record<string, string>)?.name) || '-'}</td>
                        <td className="py-2 pr-4"><code className="text-emerald-400 text-xs">{log.endpoint as string}</code></td>
                        <td className="py-2 pr-4 text-slate-400 text-xs">{(log.model as string) || '-'}</td>
                        <td className="py-2 pr-4 text-slate-300 text-xs">{(log.tokensIn as number) + (log.tokensOut as number)}</td>
                        <td className="py-2 pr-4 text-slate-300 text-xs">{log.duration as number}ms</td>
                        <td className="py-2">
                          <span className={`text-xs px-2 py-0.5 rounded-full ${
                            log.status === 'success'
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-red-500/10 text-red-400'
                          }`}>
                            {log.status === 'success' ? '成功' : '失败'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list view */}
              <div className="md:hidden space-y-3">
                {recentLogs.map((log: Record<string, unknown>) => (
                  <div key={log.id as string} className="bg-slate-700/30 rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <code className="text-emerald-400 text-xs">{log.endpoint as string}</code>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${
                        log.status === 'success'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-red-500/10 text-red-400'
                      }`}>
                        {log.status === 'success' ? '成功' : '失败'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{((log.apiKey as Record<string, string>)?.name) || '-'}</span>
                      <span>{(log.model as string) || '-'}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{new Date(log.createdAt as string).toLocaleString('zh-CN')}</span>
                      <span>{(log.tokensIn as number) + (log.tokensOut as number)} tokens · {log.duration as number}ms</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-slate-500 text-sm">暂无请求记录</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
