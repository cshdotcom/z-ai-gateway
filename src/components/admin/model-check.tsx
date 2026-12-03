'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useApi } from './auth-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Cpu, CheckCircle, XCircle, Loader2, RefreshCw, Zap, Image, Mic, Video, Search, Eye } from 'lucide-react';

interface ModelInfo {
  id: string;
  object: string;
  created: number;
  owned_by: string;
  type?: string;
  capabilities?: string[];
  max_tokens?: number;
}

interface CheckResult {
  model: string;
  available: boolean;
  type?: string;
  capabilities?: string[];
  max_tokens?: number;
  latency_ms?: number;
  error?: string;
  test_result?: string;
  note?: string;
}

const TYPE_ICONS: Record<string, React.ElementType> = {
  chat: Zap,
  image: Image,
  audio: Mic,
  video: Video,
  search: Search,
};

const TYPE_COLORS: Record<string, string> = {
  chat: 'text-blue-400 bg-blue-500/10',
  image: 'text-purple-400 bg-purple-500/10',
  audio: 'text-amber-400 bg-amber-500/10',
  video: 'text-rose-400 bg-rose-500/10',
  search: 'text-teal-400 bg-teal-500/10',
};

const CAPABILITY_LABELS: Record<string, string> = {
  chat: '对话',
  vision: '视觉',
  reasoning: '推理',
  'image-generation': '图片生成',
  tts: '语音合成',
  asr: '语音识别',
  'video-generation': '视频生成',
  'web-search': '网络搜索',
  'page-reader': '网页读取',
};

export default function ModelCheck() {
  const { request } = useApi();
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [checkResults, setCheckResults] = useState<Record<string, CheckResult>>({});
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState<Record<string, boolean>>({});
  const [checkingAll, setCheckingAll] = useState<string | null>(null); // 'all' or specific type
  const [filterType, setFilterType] = useState<string>('all');

  useEffect(() => {
    loadModels();
  }, []);

  const loadModels = async () => {
    try {
      const res = await request('/api/v1/models');
      if (res.ok) {
        const data = await res.json();
        setModels(data.data || []);
      }
    } catch (err) {
      console.error('Load models error:', err);
    } finally {
      setLoading(false);
    }
  };

  const checkModel = useCallback(async (modelId: string, testType?: string) => {
    setChecking(prev => ({ ...prev, [modelId]: true }));
    try {
      const res = await request('/api/v1/models', {
        method: 'POST',
        body: JSON.stringify({ model: modelId, test_type: testType }),
      });
      const data = await res.json();
      setCheckResults(prev => ({ ...prev, [modelId]: data }));
    } catch (err) {
      setCheckResults(prev => ({
        ...prev,
        [modelId]: { model: modelId, available: false, error: err instanceof Error ? err.message : String(err) },
      }));
    } finally {
      setChecking(prev => ({ ...prev, [modelId]: false }));
    }
  }, [request]);

  const checkAllByType = useCallback(async (type: string) => {
    setCheckingAll(type);
    const filtered = models.filter(m => (m.type || 'other') === type);
    for (const model of filtered) {
      await checkModel(model.id, type);
      await new Promise(r => setTimeout(r, 300));
    }
    setCheckingAll(null);
  }, [models, checkModel]);

  const checkAllModels = useCallback(async () => {
    setCheckingAll('all');
    for (const model of models) {
      await checkModel(model.id, model.type);
      await new Promise(r => setTimeout(r, 300));
    }
    setCheckingAll(null);
  }, [models, checkModel]);

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-slate-400">加载中...</div>;
  }

  // Group models by type
  const grouped = models.reduce<Record<string, ModelInfo[]>>((acc, model) => {
    const type = model.type || 'other';
    if (!acc[type]) acc[type] = [];
    acc[type].push(model);
    return acc;
  }, {});

  // Filter groups
  const filteredGroups = filterType === 'all' ? grouped : { [filterType]: grouped[filterType] || [] };

  // Count stats
  const typeStats = Object.entries(grouped).map(([type, typeModels]) => ({
    type,
    total: typeModels.length,
    checked: typeModels.filter(m => checkResults[m.id] !== undefined).length,
    available: typeModels.filter(m => checkResults[m.id]?.available).length,
  }));

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-white">模型检测</h2>
          <p className="text-slate-400 mt-1 text-sm">检测各模型可用性和响应延迟（支持所有模型类型）</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="bg-slate-800 border-slate-700 text-white w-[120px] h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-slate-700">
              <SelectItem value="all">全部类型</SelectItem>
              <SelectItem value="chat">聊天</SelectItem>
              <SelectItem value="image">图片</SelectItem>
              <SelectItem value="audio">音频</SelectItem>
              <SelectItem value="video">视频</SelectItem>
              <SelectItem value="search">搜索</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={loadModels} variant="ghost" className="text-slate-400 hover:text-white" size="sm">
            <RefreshCw className="w-4 h-4" />
          </Button>
          <Button
            onClick={checkAllModels}
            disabled={checkingAll !== null}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm"
          >
            {checkingAll === 'all' ? (
              <><Loader2 className="w-4 h-4 mr-1 md:mr-2 animate-spin" /> 检测中...</>
            ) : (
              <><Eye className="w-4 h-4 mr-1 md:mr-2" /> 检测全部</>
            )}
          </Button>
        </div>
      </div>

      {/* Stats summary */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-4">
        {['chat', 'image', 'audio', 'video', 'search'].map((type) => {
          const Icon = TYPE_ICONS[type] || Cpu;
          const stat = typeStats.find(s => s.type === type);
          const count = stat?.total || 0;
          const available = stat?.available || 0;
          return (
            <Card key={type} className="bg-slate-800/50 border-slate-700 cursor-pointer hover:border-slate-600 transition-colors" onClick={() => setFilterType(filterType === type ? 'all' : type)}>
              <CardContent className="p-3 md:p-4 flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${TYPE_COLORS[type] || 'bg-slate-700 text-slate-400'}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-white font-medium text-sm">{count} 个模型</p>
                  <p className="text-slate-500 text-xs">{available > 0 ? `${available} 可用` : count > 0 ? '未检测' : '无模型'}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Model groups */}
      {Object.entries(filteredGroups).map(([type, typeModels]) => {
        const Icon = TYPE_ICONS[type] || Cpu;
        const typeLabel = type === 'chat' ? '聊天模型' : type === 'image' ? '图片模型' : type === 'audio' ? '音频模型' : type === 'video' ? '视频模型' : type === 'search' ? '搜索模型' : '其他';
        return (
          <Card key={type} className="bg-slate-800/50 border-slate-700">
            <CardHeader className="p-3 md:p-6 pb-2 md:pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Icon className={`w-5 h-5 ${TYPE_COLORS[type]?.split(' ')[0] || 'text-slate-400'}`} />
                  <CardTitle className="text-white text-sm md:text-base">{typeLabel}</CardTitle>
                  <span className="text-slate-500 text-xs">({typeModels.length})</span>
                </div>
                <Button
                  onClick={() => checkAllByType(type)}
                  disabled={checkingAll !== null}
                  variant="ghost"
                  size="sm"
                  className="text-slate-400 hover:text-white text-xs"
                >
                  {checkingAll === type ? (
                    <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> 检测中</>
                  ) : (
                    <><Cpu className="w-3 h-3 mr-1" /> 检测此类型</>
                  )}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="space-y-2">
                {typeModels.map((model) => {
                  const result = checkResults[model.id];
                  const isChecking = checking[model.id];
                  return (
                    <div
                      key={model.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-700/30 hover:bg-slate-700/50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {result?.available ? (
                          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : result?.available === false ? (
                          <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-slate-600 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-white text-sm font-mono">{model.id}</p>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            {model.capabilities?.map(cap => (
                              <span key={cap} className="text-xs bg-slate-600/50 text-slate-400 px-1.5 py-0.5 rounded">
                                {CAPABILITY_LABELS[cap] || cap}
                              </span>
                            ))}
                            {model.max_tokens ? (
                              <span className="text-xs text-slate-500">max {model.max_tokens.toLocaleString()} tokens</span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {result?.latency_ms !== undefined && (
                          <span className={`text-xs ${result.available ? 'text-emerald-400' : 'text-red-400'}`}>
                            {result.latency_ms}ms
                          </span>
                        )}
                        {result?.note && (
                          <span className="text-xs text-slate-500 max-w-[120px] truncate hidden sm:inline" title={result.note}>
                            {result.note}
                          </span>
                        )}
                        {result?.error && (
                          <span className="text-xs text-red-400 max-w-[120px] truncate" title={result.error}>
                            {result.error}
                          </span>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => checkModel(model.id, type)}
                          disabled={isChecking}
                          className="text-slate-400 hover:text-white h-8 w-8 p-0"
                        >
                          {isChecking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cpu className="w-4 h-4" />}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
