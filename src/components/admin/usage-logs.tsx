'use client';

import React, { useEffect, useState } from 'react';
import { useApi } from './auth-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FileText, Search, ChevronLeft, ChevronRight, RefreshCw, Filter, Globe } from 'lucide-react';

interface UsageLogItem {
  id: string;
  apiKeyId: string;
  endpoint: string;
  tokensIn: number;
  tokensOut: number;
  model: string;
  duration: number;
  status: string;
  error: string | null;
  clientIp: string;
  createdAt: string;
  apiKey: { name: string; key: string };
}

export default function UsageLogs() {
  const { request } = useApi();
  const [logs, setLogs] = useState<UsageLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    endpoint: '',
    status: '',
    startDate: '',
    endDate: '',
  });

  useEffect(() => {
    loadLogs();
  }, [page]);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '20',
        ...(filters.endpoint && { endpoint: filters.endpoint }),
        ...(filters.status && { status: filters.status }),
        ...(filters.startDate && { startDate: filters.startDate }),
        ...(filters.endDate && { endDate: filters.endDate }),
      });
      const res = await request(`/api/admin/usage-logs?${params}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
        setTotalPages(data.totalPages || 1);
        setTotal(data.total || 0);
      }
    } catch (err) {
      console.error('Load logs error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setPage(1);
    loadLogs();
  };

  const resetFilters = () => {
    setFilters({ endpoint: '', status: '', startDate: '', endDate: '' });
    setPage(1);
    setTimeout(loadLogs, 0);
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-white">使用日志</h2>
          <p className="text-slate-400 mt-1 text-sm">共 {total} 条记录</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => setShowFilters(!showFilters)}
            variant="ghost"
            className={`text-slate-400 hover:text-white ${showFilters ? 'bg-slate-700' : ''}`}
            size="sm"
          >
            <Filter className="w-4 h-4 md:mr-1" />
            <span className="hidden sm:inline">筛选</span>
          </Button>
          <Button onClick={loadLogs} variant="ghost" className="text-slate-400 hover:text-white" size="sm">
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Filters - collapsible */}
      {showFilters && (
        <Card className="bg-slate-800/50 border-slate-700">
          <CardContent className="p-3 md:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4 items-end">
              <div className="space-y-1 md:space-y-2">
                <label className="text-xs font-medium text-slate-400">接口</label>
                <Input
                  value={filters.endpoint}
                  onChange={(e) => setFilters({ ...filters, endpoint: e.target.value })}
                  placeholder="/v1/chat/completions"
                  className="bg-slate-900/50 border-slate-600 text-white text-sm h-9"
                />
              </div>
              <div className="space-y-1 md:space-y-2">
                <label className="text-xs font-medium text-slate-400">状态</label>
                <Select value={filters.status} onValueChange={(v) => setFilters({ ...filters, status: v })}>
                  <SelectTrigger className="bg-slate-900/50 border-slate-600 text-white h-9">
                    <SelectValue placeholder="全部" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    <SelectItem value="">全部</SelectItem>
                    <SelectItem value="success">成功</SelectItem>
                    <SelectItem value="error">失败</SelectItem>
                    <SelectItem value="rate_limited">频率限制</SelectItem>
                    <SelectItem value="quota_exceeded">额度超限</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1 md:space-y-2">
                <label className="text-xs font-medium text-slate-400">开始日期</label>
                <Input
                  type="date"
                  value={filters.startDate}
                  onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                  className="bg-slate-900/50 border-slate-600 text-white text-sm h-9"
                />
              </div>
              <div className="space-y-1 md:space-y-2">
                <label className="text-xs font-medium text-slate-400">结束日期</label>
                <Input
                  type="date"
                  value={filters.endDate}
                  onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                  className="bg-slate-900/50 border-slate-600 text-white text-sm h-9"
                />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleSearch} className="bg-emerald-600 hover:bg-emerald-700 text-white flex-1 h-9 text-sm">
                  <Search className="w-3.5 h-3.5 mr-1" /> 搜索
                </Button>
                <Button onClick={resetFilters} variant="ghost" className="text-slate-400 hover:text-white h-9 text-sm">
                  重置
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Logs Table / Cards */}
      <Card className="bg-slate-800/50 border-slate-700">
        <CardContent className="p-3 md:p-6">
          {loading ? (
            <div className="text-center py-8 text-slate-400">加载中...</div>
          ) : logs.length > 0 ? (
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
                      <th className="text-right text-slate-400 font-medium pb-3 pr-4">输入Token</th>
                      <th className="text-right text-slate-400 font-medium pb-3 pr-4">输出Token</th>
                      <th className="text-right text-slate-400 font-medium pb-3 pr-4">耗时</th>
                      <th className="text-left text-slate-400 font-medium pb-3 pr-4">IP</th>
                      <th className="text-left text-slate-400 font-medium pb-3">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.id} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                        <td className="py-2.5 pr-4 text-slate-300 text-xs whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString('zh-CN')}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-300 text-xs">{log.apiKey?.name || '-'}</td>
                        <td className="py-2.5 pr-4">
                          <code className="text-emerald-400 text-xs bg-slate-700/50 px-1.5 py-0.5 rounded">{log.endpoint}</code>
                        </td>
                        <td className="py-2.5 pr-4 text-slate-400 text-xs">{log.model || '-'}</td>
                        <td className="py-2.5 pr-4 text-right text-slate-300 text-xs">{log.tokensIn.toLocaleString()}</td>
                        <td className="py-2.5 pr-4 text-right text-slate-300 text-xs">{log.tokensOut.toLocaleString()}</td>
                        <td className="py-2.5 pr-4 text-right text-slate-300 text-xs">{log.duration}ms</td>
                        <td className="py-2.5 pr-4">
                          <span className="text-xs text-slate-400 flex items-center gap-1">
                            <Globe className="w-3 h-3" />
                            {log.clientIp || '-'}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <span className={`text-xs px-2 py-0.5 rounded-full ${
                            log.status === 'success' ? 'bg-emerald-500/10 text-emerald-400' :
                            log.status === 'rate_limited' ? 'bg-amber-500/10 text-amber-400' :
                            'bg-red-500/10 text-red-400'
                          }`}>
                            {log.status === 'success' ? '成功' :
                             log.status === 'rate_limited' ? '限流' :
                             log.status === 'quota_exceeded' ? '超限' : '失败'}
                          </span>
                          {log.error && (
                            <p className="text-xs text-red-400 mt-1 max-w-[200px] truncate" title={log.error}>{log.error}</p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list view */}
              <div className="md:hidden space-y-3">
                {logs.map((log) => (
                  <div key={log.id} className="bg-slate-700/30 rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-emerald-400 text-xs bg-slate-700/50 px-1.5 py-0.5 rounded truncate">{log.endpoint}</code>
                      <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${
                        log.status === 'success' ? 'bg-emerald-500/10 text-emerald-400' :
                        log.status === 'rate_limited' ? 'bg-amber-500/10 text-amber-400' :
                        'bg-red-500/10 text-red-400'
                      }`}>
                        {log.status === 'success' ? '成功' :
                         log.status === 'rate_limited' ? '限流' :
                         log.status === 'quota_exceeded' ? '超限' : '失败'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{log.apiKey?.name || '-'}</span>
                      <span>{log.model || '-'}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{new Date(log.createdAt).toLocaleString('zh-CN')}</span>
                      <span>{(log.tokensIn + log.tokensOut)} tokens · {log.duration}ms</span>
                    </div>
                    {log.clientIp && log.clientIp !== 'unknown' && (
                      <div className="flex items-center gap-1 text-xs text-slate-500">
                        <Globe className="w-3 h-3" />
                        {log.clientIp}
                      </div>
                    )}
                    {log.error && (
                      <p className="text-xs text-red-400 truncate" title={log.error}>{log.error}</p>
                    )}
                  </div>
                ))}
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-700">
                <p className="text-xs md:text-sm text-slate-400">
                  第 {page}/{totalPages} 页
                </p>
                <div className="flex items-center gap-1 md:gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                    className="text-slate-400 hover:text-white h-8 w-8 p-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    const start = Math.max(1, Math.min(page - 2, totalPages - 4));
                    const p = start + i;
                    if (p > totalPages) return null;
                    return (
                      <Button
                        key={p}
                        variant={p === page ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => setPage(p)}
                        className={`h-8 w-8 p-0 text-xs ${p === page ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
                      >
                        {p}
                      </Button>
                    );
                  })}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage(page + 1)}
                    className="text-slate-400 hover:text-white h-8 w-8 p-0"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center py-12">
              <FileText className="w-12 h-12 text-slate-600 mb-4" />
              <p className="text-slate-400">暂无使用日志</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
