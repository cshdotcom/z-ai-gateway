'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useApi } from './auth-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  FlaskConical,
  Play,
  Copy,
  Check,
  Loader2,
  ChevronDown,
  ChevronUp,
  Settings2,
  Zap,
  Image,
  Mic,
  Video,
  Search,
  Globe,
  FileText,
  Brain,
  Wifi,
  Clock,
  Server,
  RefreshCw,
  StopCircle,
  Download,
  ListVideo,
  Key,
} from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────

type ChatMode = 'normal' | 'rag' | 'web_chat';

interface ApiEndpoint {
  id: string;
  name: string;
  method: 'GET' | 'POST';
  path: string;
  description: string;
  category: string;
  bodyTemplate: string;
  contentType?: string;
  icon: React.ElementType;
}

interface AdvancedParams {
  temperature: number;
  top_p: number;
  max_tokens: number;
  frequency_penalty: number;
  presence_penalty: number;
}

interface VideoTask {
  taskId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'succeeded' | 'SUCCESS' | 'PROCESSING' | 'FAILED';
  result?: string;
  polling: boolean;
  progress?: number;
}

interface ApiKeyOption {
  id: string;
  name: string;
  key: string;
}

// ─── JSON Syntax Highlighting ────────────────────────────────────────────────

function JsonHighlighted({ text }: { text: string }) {
  if (text.startsWith('//') || text.startsWith('[') || text.startsWith('返回') || text.startsWith('FormData') || text.startsWith('同')) {
    return <span className="text-slate-300 whitespace-pre-wrap">{text}</span>;
  }

  // Validate it's JSON outside of render path
  let isValidJson = false;
  try {
    JSON.parse(text);
    isValidJson = true;
  } catch {
    isValidJson = false;
  }

  if (!isValidJson) {
    return <span className="text-slate-300 whitespace-pre-wrap">{text}</span>;
  }

  // Tokenize and highlight
  const lines = text.split('\n');
  return (
    <span className="whitespace-pre-wrap">
      {lines.map((line, lineIdx) => (
        <React.Fragment key={lineIdx}>
          {lineIdx > 0 && '\n'}
          <JsonLine line={line} />
        </React.Fragment>
      ))}
    </span>
  );
}

function JsonLine({ line }: { line: string }) {
  // Match key-value patterns in JSON
  const parts: React.ReactNode[] = [];
  let remaining = line;
  let key = 0;

  // Match: "key": value
  const kvPattern = /^(\s*)("(?:[^"\\]|\\.)*")\s*(:\s*)/;
  // Match string value
  const strValuePattern = /^("(?:[^"\\]|\\.)*")/;
  // Match number value
  const numValuePattern = /^(-?\d+\.?\d*(?:e[+-]?\d+)?)/;
  // Match boolean/null
  const boolNullPattern = /^(true|false|null)/;
  // Match comma/bracket after value
  const commaPattern = /^(,?\s*[\]}]?\s*)/;

  while (remaining.length > 0) {
    // Try key
    const kvMatch = remaining.match(kvPattern);
    if (kvMatch) {
      parts.push(<span key={key++} className="text-slate-500">{kvMatch[1]}</span>);
      parts.push(<span key={key++} className="text-emerald-400">{kvMatch[2]}</span>);
      parts.push(<span key={key++} className="text-slate-500">{kvMatch[3]}</span>);
      remaining = remaining.slice(kvMatch[0].length);

      // Now parse the value
      const strMatch = remaining.match(strValuePattern);
      const numMatch = remaining.match(numValuePattern);
      const boolMatch = remaining.match(boolNullPattern);

      if (strMatch) {
        parts.push(<span key={key++} className="text-amber-300">{strMatch[1]}</span>);
        remaining = remaining.slice(strMatch[0].length);
      } else if (numMatch) {
        parts.push(<span key={key++} className="text-blue-300">{numMatch[1]}</span>);
        remaining = remaining.slice(numMatch[0].length);
      } else if (boolMatch) {
        const val = boolMatch[1];
        const color = val === 'true' || val === 'false' ? 'text-purple-400' : 'text-red-400';
        parts.push(<span key={key++} className={color}>{val}</span>);
        remaining = remaining.slice(boolMatch[0].length);
      }

      // Comma/bracket
      const cMatch = remaining.match(commaPattern);
      if (cMatch && cMatch[0].trim().length > 0) {
        parts.push(<span key={key++} className="text-slate-500">{cMatch[0]}</span>);
        remaining = remaining.slice(cMatch[0].length);
      }
      continue;
    }

    // Fallback: just output the rest
    parts.push(<span key={key++} className="text-slate-500">{remaining}</span>);
    break;
  }

  return <>{parts}</>;
}

// ─── Endpoint Definitions ────────────────────────────────────────────────────

const API_ENDPOINTS: ApiEndpoint[] = [
  {
    id: 'chat-completions',
    name: 'Chat Completions',
    method: 'POST',
    path: '/api/v1/chat/completions',
    description: 'OpenAI 兼容的聊天补全接口，支持普通/RAG/Web+Chat 模式',
    category: 'chat',
    bodyTemplate: JSON.stringify(
      {
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: '你好，请简单介绍一下你自己' }],
        stream: false,
      },
      null,
      2
    ),
    icon: Zap,
  },
  {
    id: 'models',
    name: 'Models List',
    method: 'GET',
    path: '/api/v1/models',
    description: '获取可用模型列表',
    category: 'chat',
    bodyTemplate: '',
    icon: Server,
  },
  {
    id: 'image-gen',
    name: 'Image Generation',
    method: 'POST',
    path: '/api/v1/images/generations',
    description: '生成图片',
    category: 'image',
    bodyTemplate: JSON.stringify(
      {
        model: 'dall-e-3',
        prompt: '一只可爱的小猫在花园里玩耍',
        size: '1024x1024',
      },
      null,
      2
    ),
    icon: Image,
  },
  {
    id: 'image-edit',
    name: 'Image Edit',
    method: 'POST',
    path: '/api/v1/images/edits',
    description: '编辑图片（需要提供源图片）',
    category: 'image',
    bodyTemplate: JSON.stringify(
      {
        model: 'dall-e-3',
        prompt: '把背景换成海滩',
        image: 'https://example.com/photo.jpg',
        size: '1024x1024',
      },
      null,
      2
    ),
    icon: Image,
  },
  {
    id: 'tts',
    name: 'Text-to-Speech',
    method: 'POST',
    path: '/api/v1/audio/speech',
    description: '文本转语音（返回音频流）',
    category: 'audio',
    bodyTemplate: JSON.stringify(
      {
        model: 'tts-1',
        input: '你好，这是一个语音合成测试。',
        voice: 'alloy',
      },
      null,
      2
    ),
    icon: Mic,
  },
  {
    id: 'asr',
    name: 'Speech-to-Text',
    method: 'POST',
    path: '/api/v1/audio/transcriptions',
    description: '语音转文本（需上传音频文件）',
    category: 'audio',
    bodyTemplate: '此接口需要 FormData 上传文件，请使用 curl 或其他工具测试',
    contentType: 'multipart/form-data',
    icon: Mic,
  },
  {
    id: 'video-gen',
    name: 'Video Generation',
    method: 'POST',
    path: '/api/v1/videos/generations',
    description: '生成视频（异步任务，返回 task_id）',
    category: 'video',
    bodyTemplate: JSON.stringify(
      {
        model: 'cogvideox-2',
        prompt: '一只猫在阳台上晒太阳',
        quality: 'speed',
        with_audio: false,
      },
      null,
      2
    ),
    icon: Video,
  },
  {
    id: 'video-tasks',
    name: 'Video Tasks List',
    method: 'POST',
    path: '/api/v1/videos/tasks',
    description: '列出视频生成任务',
    category: 'video',
    bodyTemplate: JSON.stringify(
      {
        page: 1,
        page_size: 10,
      },
      null,
      2
    ),
    icon: ListVideo,
  },
  {
    id: 'web-search',
    name: 'Web Search',
    method: 'POST',
    path: '/api/v1/search',
    description: '网络搜索（Bing Search API 兼容格式）',
    category: 'search',
    bodyTemplate: JSON.stringify(
      {
        query: '人工智能最新进展',
        num: 5,
      },
      null,
      2
    ),
    icon: Search,
  },
  {
    id: 'web-search-get',
    name: 'Web Search (GET)',
    method: 'GET',
    path: '/api/v1/search?q=人工智能最新进展&count=5',
    description: '网络搜索 GET 方式',
    category: 'search',
    bodyTemplate: '',
    icon: Search,
  },
  {
    id: 'page-reader',
    name: 'Page Reader',
    method: 'POST',
    path: '/api/v1/page-reader',
    description: '网页内容提取',
    category: 'search',
    bodyTemplate: JSON.stringify(
      {
        url: 'https://www.example.com',
      },
      null,
      2
    ),
    icon: Globe,
  },
  {
    id: 'page-reader-get',
    name: 'Page Reader (GET)',
    method: 'GET',
    path: '/api/v1/page-reader?url=https://www.example.com',
    description: '网页内容提取 GET 方式',
    category: 'search',
    bodyTemplate: '',
    icon: Globe,
  },
  {
    id: 'functions-list',
    name: 'Functions List',
    method: 'GET',
    path: '/api/v1/functions/invoke',
    description: '获取可用的 AI 技能函数列表（web_search, page_reader 等）',
    category: 'functions',
    bodyTemplate: '',
    icon: Brain,
  },
  {
    id: 'functions-invoke-search',
    name: 'Function: Web Search',
    method: 'POST',
    path: '/api/v1/functions/invoke',
    description: '调用 web_search 技能函数搜索互联网',
    category: 'functions',
    bodyTemplate: JSON.stringify(
      {
        function: 'web_search',
        arguments: {
          query: '人工智能最新进展',
          num: 5,
        },
      },
      null,
      2
    ),
    icon: Search,
  },
  {
    id: 'functions-invoke-reader',
    name: 'Function: Page Reader',
    method: 'POST',
    path: '/api/v1/functions/invoke',
    description: '调用 page_reader 技能函数提取网页内容',
    category: 'functions',
    bodyTemplate: JSON.stringify(
      {
        function: 'page_reader',
        arguments: {
          url: 'https://www.example.com',
        },
      },
      null,
      2
    ),
    icon: Globe,
  },
];

const CATEGORY_META: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  chat: { label: '对话', color: 'text-blue-400 bg-blue-500/20', icon: Zap },
  image: { label: '图片', color: 'text-purple-400 bg-purple-500/20', icon: Image },
  audio: { label: '音频', color: 'text-amber-400 bg-amber-500/20', icon: Mic },
  video: { label: '视频', color: 'text-rose-400 bg-rose-500/20', icon: Video },
  search: { label: '搜索', color: 'text-teal-400 bg-teal-500/20', icon: Search },
  functions: { label: 'AI技能', color: 'text-cyan-400 bg-cyan-500/20', icon: Brain },
};

// ─── Component ───────────────────────────────────────────────────────────────

export default function ApiTester() {
  const { request } = useApi();

  // Request state
  const [selectedEndpoint, setSelectedEndpoint] = useState<string>('chat-completions');
  const [apiKey, setApiKey] = useState('');
  const [requestBody, setRequestBody] = useState(API_ENDPOINTS[0].bodyTemplate);
  const [customPath, setCustomPath] = useState('');

  // Chat mode state
  const [chatMode, setChatMode] = useState<ChatMode>('normal');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchNum, setSearchNum] = useState(5);

  // Advanced params state
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advParams, setAdvParams] = useState<AdvancedParams>({
    temperature: 0.7,
    top_p: 1.0,
    max_tokens: 2048,
    frequency_penalty: 0,
    presence_penalty: 0,
  });
  const [useAdvParams, setUseAdvParams] = useState(false);

  // Response state
  const [response, setResponse] = useState<string>('');
  const [streamingText, setStreamingText] = useState('');
  const [loading, setLoading] = useState(false);
  const [responseTime, setResponseTime] = useState<number | null>(null);
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [responseHeaders, setResponseHeaders] = useState<Record<string, string>>({});
  const [clientIp, setClientIp] = useState<string>('');

  // Video task polling
  const [videoTask, setVideoTask] = useState<VideoTask | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollingCountRef = useRef<number>(0);

  // UI state
  const [copied, setCopied] = useState(false);
  const [showBody, setShowBody] = useState(true);
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // API key dropdown state
  const [apiKeyList, setApiKeyList] = useState<ApiKeyOption[]>([]);
  const [showKeyDropdown, setShowKeyDropdown] = useState(false);

  // Code generation tab
  const [codeTab, setCodeTab] = useState<'curl' | 'python'>('curl');

  const currentEndpoint = API_ENDPOINTS.find((e) => e.id === selectedEndpoint) || API_ENDPOINTS[0];

  // Load API keys for dropdown
  useEffect(() => {
    const loadApiKeys = async () => {
      try {
        const res = await request('/api/admin/api-keys');
        if (res.ok) {
          const data = await res.json();
          setApiKeyList((data.keys || []).map((k: { id: string; name: string; key: string }) => ({
            id: k.id,
            name: k.name,
            key: k.key,
          })));
        }
      } catch {
        // silently fail
      }
    };
    loadApiKeys();
  }, [request]);

  // Listen for pre-fill data from API docs
  useEffect(() => {
    const handlePrefill = () => {
      const stored = localStorage.getItem('api_tester_prefill');
      if (stored) {
        try {
          const data = JSON.parse(stored);
          if (data.endpointId) {
            const ep = API_ENDPOINTS.find(e => e.id === data.endpointId);
            if (ep) {
              setSelectedEndpoint(ep.id);
              setRequestBody(data.requestBody || ep.bodyTemplate);
              setCustomPath(data.path || ep.path);
              setResponse('');
              setStreamingText('');
              setResponseTime(null);
              setResponseStatus(null);
              setResponseHeaders({});
              setClientIp('');
              setVideoTask(null);
              setAudioBlobUrl(null);
            }
          }
        } catch {
          // ignore
        }
        localStorage.removeItem('api_tester_prefill');
      }
    };

    handlePrefill();
    window.addEventListener('navigate-to-tester', handlePrefill);
    return () => window.removeEventListener('navigate-to-tester', handlePrefill);
  }, []);

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
      if (audioBlobUrl) URL.revokeObjectURL(audioBlobUrl);
    };
  }, [audioBlobUrl]);

  // ─── Copy to Clipboard ──────────────────────────────────────────────────────

  const copyToClipboard = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, []);

  // ─── Handlers ─────────────────────────────────────────────────────────────

  const handleEndpointChange = useCallback((id: string) => {
    const ep = API_ENDPOINTS.find((e) => e.id === id);
    if (ep) {
      setSelectedEndpoint(id);
      setRequestBody(ep.bodyTemplate);
      setCustomPath(ep.path);
      setResponse('');
      setStreamingText('');
      setResponseTime(null);
      setResponseStatus(null);
      setResponseHeaders({});
      setClientIp('');
      setVideoTask(null);
      setAudioBlobUrl(null);
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      // Reset chat mode if not a chat endpoint
      if (id !== 'chat-completions') {
        setChatMode('normal');
      }
    }
  }, []);

  const extractHeaders = useCallback((headers: Headers): Record<string, string> => {
    const result: Record<string, string> = {};
    headers.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }, []);

  const buildRequestBody = useCallback((): string => {
    if (selectedEndpoint !== 'chat-completions') {
      return requestBody;
    }

    try {
      const body = JSON.parse(requestBody);

      // Apply chat mode
      if (chatMode === 'rag') {
        body.mode = 'rag';
        body.query = searchQuery || body.messages?.[0]?.content || '';
        body.search_num = searchNum;
      } else if (chatMode === 'web_chat') {
        body.mode = 'web_chat';
        body.query = searchQuery || body.messages?.[0]?.content || '';
        body.search_num = searchNum;
      }

      // Apply advanced parameters
      if (useAdvParams) {
        body.temperature = advParams.temperature;
        body.top_p = advParams.top_p;
        body.max_tokens = advParams.max_tokens;
        body.frequency_penalty = advParams.frequency_penalty;
        body.presence_penalty = advParams.presence_penalty;
      }

      return JSON.stringify(body, null, 2);
    } catch {
      return requestBody;
    }
  }, [selectedEndpoint, requestBody, chatMode, searchQuery, searchNum, useAdvParams, advParams]);

  const handleSend = useCallback(async () => {
    setLoading(true);
    setResponse('');
    setStreamingText('');
    setResponseTime(null);
    setResponseStatus(null);
    setResponseHeaders({});
    setClientIp('');
    setVideoTask(null);
    setAudioBlobUrl(null);

    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }

    const startTime = Date.now();
    const ep = currentEndpoint;

    // Create abort controller
    const abortController = new AbortController();
    abortRef.current = abortController;

    try {
      const headers: Record<string, string> = {};
      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }

      const path = customPath || ep.path;
      const finalBody = buildRequestBody();
      const isStreamRequest =
        ep.method === 'POST' && finalBody.includes('"stream": true');

      if (ep.method === 'GET') {
        const res = await fetch(path, { headers, signal: abortController.signal });
        setResponseStatus(res.status);
        setResponseHeaders(extractHeaders(res.headers));
        const ip = res.headers.get('x-client-ip') || res.headers.get('x-forwarded-for') || '';
        if (ip) setClientIp(ip);
        const data = await res.json();
        setResponse(JSON.stringify(data, null, 2));
        setResponseTime(Date.now() - startTime);
      } else if (ep.id === 'tts') {
        // Audio TTS - returns audio stream
        const res = await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: finalBody,
          signal: abortController.signal,
        });
        setResponseStatus(res.status);
        setResponseHeaders(extractHeaders(res.headers));
        const ip = res.headers.get('x-client-ip') || res.headers.get('x-forwarded-for') || '';
        if (ip) setClientIp(ip);

        if (res.ok) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          setAudioBlobUrl(url);
          setResponse(`[音频已生成，大小: ${(blob.size / 1024).toFixed(1)} KB，类型: ${blob.type}]`);
        } else {
          const data = await res.json();
          setResponse(JSON.stringify(data, null, 2));
        }
        setResponseTime(Date.now() - startTime);
      } else if (ep.id === 'video-gen') {
        // Video generation - async task
        const res = await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: finalBody,
          signal: abortController.signal,
        });
        setResponseStatus(res.status);
        setResponseHeaders(extractHeaders(res.headers));
        const ip = res.headers.get('x-client-ip') || res.headers.get('x-forwarded-for') || '';
        if (ip) setClientIp(ip);

        const data = await res.json();
        setResponse(JSON.stringify(data, null, 2));
        setResponseTime(Date.now() - startTime);

        // If we got a task_id, auto-start polling
        const taskId = data.task_id || data.id || data.data?.task_id;
        if (taskId) {
          setVideoTask({ taskId, status: 'pending', polling: false, progress: 0 });
          // Auto-start polling after a brief delay
          setTimeout(() => {
            startPolling(taskId);
          }, 500);
        }
      } else if (isStreamRequest) {
        // Streaming SSE request
        const res = await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: finalBody,
          signal: abortController.signal,
        });
        setResponseStatus(res.status);
        setResponseHeaders(extractHeaders(res.headers));
        const ip = res.headers.get('x-client-ip') || res.headers.get('x-forwarded-for') || '';
        if (ip) setClientIp(ip);

        if (!res.ok) {
          const data = await res.json();
          setResponse(JSON.stringify(data, null, 2));
          setResponseTime(Date.now() - startTime);
          setLoading(false);
          return;
        }

        const reader = res.body?.getReader();
        if (!reader) throw new Error('No reader available');

        const decoder = new TextDecoder();
        let fullText = '';
        let rawChunks = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          rawChunks += chunk;
          const lines = chunk.split('\n');
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith('data:')) continue;
            const dataStr = trimmed.slice(5).trim();
            if (dataStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(dataStr);
              const content = parsed.choices?.[0]?.delta?.content || '';
              if (content) {
                fullText += content;
                setStreamingText(fullText);
              }
            } catch {
              // skip malformed chunks
            }
          }
        }

        // Store the raw SSE response as well
        setResponse(
          `// ── Streamed Content ──\n${fullText}\n\n// ── Raw SSE Data ──\n${rawChunks.slice(0, 3000)}${rawChunks.length > 3000 ? '\n... (truncated)' : ''}`
        );
        setResponseTime(Date.now() - startTime);
      } else {
        // Standard POST request
        const res = await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: finalBody,
          signal: abortController.signal,
        });
        setResponseStatus(res.status);
        setResponseHeaders(extractHeaders(res.headers));
        const ip = res.headers.get('x-client-ip') || res.headers.get('x-forwarded-for') || '';
        if (ip) setClientIp(ip);

        // Check if response is image
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('image')) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          setAudioBlobUrl(url);
          setResponse(`[图片已生成，大小: ${(blob.size / 1024).toFixed(1)} KB，类型: ${contentType}]`);
        } else {
          const data = await res.json();
          setResponse(JSON.stringify(data, null, 2));
        }
        setResponseTime(Date.now() - startTime);
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setResponse('// 请求已取消');
      } else {
        setResponse(`Error: ${err instanceof Error ? err.message : String(err)}`);
      }
      setResponseStatus(0);
      setResponseTime(Date.now() - startTime);
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }, [currentEndpoint, apiKey, customPath, buildRequestBody, extractHeaders]);

  const handleStop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
  }, []);

  // ─── Video Task Polling ────────────────────────────────────────────────────

  const startPolling = useCallback(
    (taskId: string) => {
      if (pollingRef.current) clearInterval(pollingRef.current);
      pollingCountRef.current = 0;

      setVideoTask((prev) => (prev ? { ...prev, polling: true, progress: 0 } : null));

      const poll = async () => {
        try {
          const headers: Record<string, string> = {};
          if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

          const res = await fetch(`/api/v1/videos/results/${taskId}`, { headers });
          const data = await res.json();

          const status = data.status || data.data?.status || data.task_status || 'processing';
          pollingCountRef.current += 1;

          // Simulate progress based on polling count
          const progressEstimate = Math.min(95, pollingCountRef.current * 12);

          setVideoTask((prev) => {
            if (!prev) return null;
            return {
              ...prev,
              status: status as VideoTask['status'],
              result: JSON.stringify(data, null, 2),
              progress: status === 'completed' || status === 'succeeded' || status === 'SUCCESS'
                ? 100
                : progressEstimate,
            };
          });

          if (status === 'completed' || status === 'failed' || status === 'succeeded' || status === 'SUCCESS') {
            if (pollingRef.current) {
              clearInterval(pollingRef.current);
              pollingRef.current = null;
            }
            setVideoTask((prev) => (prev ? { ...prev, polling: false, progress: 100 } : null));
          }
        } catch (err) {
          console.error('Polling error:', err);
        }
      };

      // Poll immediately, then every 3 seconds
      poll();
      pollingRef.current = setInterval(poll, 3000);
    },
    [apiKey]
  );

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    setVideoTask((prev) => (prev ? { ...prev, polling: false } : null));
  }, []);

  // ─── Code Generation ─────────────────────────────────────────────────────

  const generateCurl = useCallback(() => {
    const ep = currentEndpoint;
    const path = customPath || ep.path;
    const key = apiKey || 'sk-YOUR-API-KEY';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const finalBody = buildRequestBody();

    if (ep.method === 'GET') {
      return `curl -X GET "${origin}${path}" \\
  -H "Authorization: Bearer ${key}"`;
    }

    return `curl -X POST "${origin}${path}" \\
  -H "Authorization: Bearer ${key}" \\
  -H "Content-Type: application/json" \\
  -d '${finalBody.replace(/\n/g, ' ').replace(/\s+/g, ' ')}'`;
  }, [currentEndpoint, customPath, apiKey, buildRequestBody]);

  const generatePython = useCallback(() => {
    const ep = currentEndpoint;
    const path = customPath || ep.path;
    const key = apiKey || 'sk-YOUR-API-KEY';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const finalBody = buildRequestBody();

    // Extract just the /api/v1/... part for base_url
    const apiPath = path.replace('/api/v1/', '/v1/');
    const baseUrl = `${origin}/api/v1`;

    if (ep.id === 'chat-completions') {
      try {
        const body = JSON.parse(finalBody);
        const messagesStr = body.messages
          ?.map((m: { role: string; content: string }) =>
            `    {"role": "${m.role}", "content": "${m.content}"}`
          )
          .join(',\n') || '';

        return `import openai

client = openai.OpenAI(
    api_key="${key}",
    base_url="${baseUrl}"
)

response = client.chat.completions.create(
    model="${body.model || 'gpt-4o-mini'}",
    messages=[
${messagesStr}
    ],
    stream=${body.stream ? 'True' : 'False'},${body.mode ? `\n    mode="${body.mode}",` : ''}${body.temperature !== undefined ? `\n    temperature=${body.temperature},` : ''}${body.max_tokens !== undefined ? `\n    max_tokens=${body.max_tokens},` : ''}
)

if ${body.stream ? 'True' : 'False'}:
    for chunk in response:
        content = chunk.choices[0].delta.content or ""
        print(content, end="")
else:
    print(response.choices[0].message.content)`;
      } catch {
        // fallback
      }
    }

    if (ep.id === 'models') {
      return `import openai

client = openai.OpenAI(
    api_key="${key}",
    base_url="${baseUrl}"
)

models = client.models.list()
for model in models.data:
    print(model.id)`;
    }

    if (ep.id === 'image-gen') {
      return `import openai

client = openai.OpenAI(
    api_key="${key}",
    base_url="${baseUrl}"
)

response = client.images.generate(
    model="dall-e-3",
    prompt="一只可爱的小猫在花园里玩耍",
    size="1024x1024",
)
print(response.data[0].url)`;
    }

    if (ep.id === 'tts') {
      return `import openai

client = openai.OpenAI(
    api_key="${key}",
    base_url="${baseUrl}"
)

response = client.audio.speech.create(
    model="tts-1",
    voice="alloy",
    input="你好，这是一个语音合成测试。",
)
with open("output.mp3", "wb") as f:
    f.write(response.content)`;
    }

    // Generic request-based example
    if (ep.method === 'GET') {
      return `import requests

response = requests.get(
    "${origin}${path}",
    headers={"Authorization": "Bearer ${key}"},
)
print(response.json())`;
    }

    return `import requests

response = requests.post(
    "${origin}${path}",
    headers={
        "Authorization": "Bearer ${key}",
        "Content-Type": "application/json",
    },
    json=${finalBody.replace(/\n/g, '\n    ')},
)
print(response.json())`;
  }, [currentEndpoint, customPath, apiKey, buildRequestBody]);

  const isChatEndpoint = selectedEndpoint === 'chat-completions';
  const isVideoEndpoint = selectedEndpoint === 'video-gen';
  const isTtsEndpoint = selectedEndpoint === 'tts';

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-white">在线测试</h2>
        <p className="text-slate-400 mt-1 text-sm">
          直接在浏览器中测试所有 API 接口，支持 RAG / Web+Chat / 流式 / 异步任务
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {/* ─── Request Panel ───────────────────────────────────────────────── */}
        <div className="space-y-4">
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader className="p-3 md:p-6 pb-2 md:pb-3">
              <CardTitle className="text-white text-sm md:text-base flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-emerald-400" />
                请求配置
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0 space-y-4">
              {/* Endpoint Select */}
              <div className="space-y-2">
                <Label className="text-slate-300 text-sm">接口</Label>
                <Select value={selectedEndpoint} onValueChange={handleEndpointChange}>
                  <SelectTrigger className="bg-slate-900/50 border-slate-600 text-white w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700 max-h-[300px]">
                    {Object.entries(CATEGORY_META).map(([cat, meta]) => {
                      const eps = API_ENDPOINTS.filter((e) => e.category === cat);
                      if (eps.length === 0) return null;
                      return (
                        <React.Fragment key={cat}>
                          <div className="px-2 py-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                            <meta.icon className="w-3 h-3" />
                            {meta.label}
                          </div>
                          {eps.map((ep) => (
                            <SelectItem key={ep.id} value={ep.id}>
                              <span className="flex items-center gap-2">
                                <span
                                  className={`text-xs font-mono px-1.5 py-0.5 rounded ${
                                    ep.method === 'GET'
                                      ? 'bg-blue-500/20 text-blue-400'
                                      : 'bg-emerald-500/20 text-emerald-400'
                                  }`}
                                >
                                  {ep.method}
                                </span>
                                {ep.name}
                              </span>
                            </SelectItem>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>

              {/* Endpoint Info Bar */}
              <div className="bg-slate-700/30 rounded-lg p-3 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-xs font-mono px-1.5 py-0.5 rounded ${
                      currentEndpoint.method === 'GET'
                        ? 'bg-blue-500/20 text-blue-400'
                        : 'bg-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    {currentEndpoint.method}
                  </span>
                  <code className="text-emerald-400 text-xs md:text-sm font-mono break-all">
                    {currentEndpoint.path}
                  </code>
                </div>
                <p className="text-slate-400 text-xs">{currentEndpoint.description}</p>
              </div>

              {/* Chat Mode Selector (only for chat completions) */}
              {isChatEndpoint && (
                <div className="space-y-2">
                  <Label className="text-slate-300 text-sm">对话模式</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      { value: 'normal', label: '普通', icon: Zap, desc: '标准对话' },
                      { value: 'rag', label: 'RAG', icon: Brain, desc: '搜索+对话' },
                      { value: 'web_chat', label: 'Web+Chat', icon: Wifi, desc: '实时搜索对话' },
                    ] as const).map((mode) => (
                      <button
                        key={mode.value}
                        onClick={() => setChatMode(mode.value)}
                        className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border transition-all text-xs ${
                          chatMode === mode.value
                            ? 'border-emerald-500 bg-emerald-500/10 text-emerald-400'
                            : 'border-slate-600 bg-slate-700/30 text-slate-400 hover:border-slate-500'
                        }`}
                      >
                        <mode.icon className="w-4 h-4" />
                        <span className="font-medium">{mode.label}</span>
                        <span className="text-[10px] opacity-70">{mode.desc}</span>
                      </button>
                    ))}
                  </div>

                  {/* Search query for RAG / Web+Chat */}
                  {chatMode !== 'normal' && (
                    <div className="space-y-3 pt-2">
                      <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">搜索关键词</Label>
                        <Input
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="输入搜索关键词..."
                          className="bg-slate-900/50 border-slate-600 text-white text-sm h-9"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">
                          搜索结果数: {searchNum}
                        </Label>
                        <Slider
                          value={[searchNum]}
                          onValueChange={([v]) => setSearchNum(v)}
                          min={1}
                          max={20}
                          step={1}
                          className="py-2"
                        />
                      </div>
                      <div className="bg-slate-700/20 rounded-md p-2.5">
                        <p className="text-[11px] text-slate-500 font-mono">
                          mode: &quot;{chatMode}&quot; · query: &quot;{searchQuery || '(从消息提取)'}&quot;
                          · search_num: {searchNum}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* API Key with Dropdown */}
              <div className="space-y-2">
                <Label className="text-slate-300 text-sm">API 密钥</Label>
                <div className="relative">
                  <div className="flex gap-2">
                    <Input
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder="sk-xxx (留空则使用管理后台认证)"
                      className="bg-slate-900/50 border-slate-600 text-white font-mono text-sm flex-1"
                    />
                    {apiKeyList.length > 0 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowKeyDropdown(!showKeyDropdown)}
                        className="border-slate-600 text-slate-400 hover:text-white hover:border-slate-500 shrink-0 px-2"
                        title="选择已有密钥"
                      >
                        <Key className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                  {/* Key Dropdown */}
                  {showKeyDropdown && apiKeyList.length > 0 && (
                    <div className="absolute top-full left-0 right-0 z-20 mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-xl max-h-48 overflow-y-auto">
                      {apiKeyList.map((k) => (
                        <button
                          key={k.id}
                          onClick={() => {
                            setApiKey(k.key);
                            setShowKeyDropdown(false);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-700/50 transition-colors text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-300 truncate">{k.name}</span>
                            <code className="text-slate-500 font-mono shrink-0">
                              {k.key.slice(0, 8)}...{k.key.slice(-4)}
                            </code>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Custom Path */}
              <div className="space-y-2">
                <Label className="text-slate-300 text-sm">请求路径</Label>
                <Input
                  value={customPath}
                  onChange={(e) => setCustomPath(e.target.value)}
                  placeholder={currentEndpoint.path}
                  className="bg-slate-900/50 border-slate-600 text-white font-mono text-sm"
                />
              </div>

              {/* Advanced Parameters (collapsible) */}
              {isChatEndpoint && (
                <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
                  <CollapsibleTrigger className="flex items-center justify-between w-full py-2 px-3 rounded-lg bg-slate-700/30 hover:bg-slate-700/50 transition-colors text-sm text-slate-300">
                    <span className="flex items-center gap-2">
                      <Settings2 className="w-4 h-4" />
                      高级参数
                    </span>
                    <div className="flex items-center gap-2">
                      {useAdvParams && (
                        <Badge
                          variant="secondary"
                          className="bg-emerald-500/10 text-emerald-400 text-[10px] px-1.5 py-0 border-emerald-500/30"
                        >
                          已启用
                        </Badge>
                      )}
                      {advancedOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </div>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-3 space-y-4">
                    {/* Enable toggle */}
                    <div className="flex items-center justify-between">
                      <Label className="text-slate-300 text-xs">启用高级参数</Label>
                      <Switch
                        checked={useAdvParams}
                        onCheckedChange={setUseAdvParams}
                        className="data-[state=checked]:bg-emerald-600"
                      />
                    </div>

                    {useAdvParams && (
                      <>
                        {/* Temperature */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label className="text-slate-400 text-xs">temperature</Label>
                            <Input
                              type="number"
                              value={advParams.temperature}
                              onChange={(e) =>
                                setAdvParams((p) => ({
                                  ...p,
                                  temperature: Math.min(2, Math.max(0, parseFloat(e.target.value) || 0)),
                                }))
                              }
                              min={0}
                              max={2}
                              step={0.1}
                              className="w-20 h-7 bg-slate-900/50 border-slate-600 text-white text-xs text-right px-2"
                            />
                          </div>
                          <Slider
                            value={[advParams.temperature]}
                            onValueChange={([v]) =>
                              setAdvParams((p) => ({ ...p, temperature: v }))
                            }
                            min={0}
                            max={2}
                            step={0.1}
                            className="py-1"
                          />
                        </div>

                        {/* Top P */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label className="text-slate-400 text-xs">top_p</Label>
                            <Input
                              type="number"
                              value={advParams.top_p}
                              onChange={(e) =>
                                setAdvParams((p) => ({
                                  ...p,
                                  top_p: Math.min(1, Math.max(0, parseFloat(e.target.value) || 0)),
                                }))
                              }
                              min={0}
                              max={1}
                              step={0.05}
                              className="w-20 h-7 bg-slate-900/50 border-slate-600 text-white text-xs text-right px-2"
                            />
                          </div>
                          <Slider
                            value={[advParams.top_p]}
                            onValueChange={([v]) =>
                              setAdvParams((p) => ({ ...p, top_p: v }))
                            }
                            min={0}
                            max={1}
                            step={0.05}
                            className="py-1"
                          />
                        </div>

                        {/* Max Tokens */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label className="text-slate-400 text-xs">max_tokens</Label>
                            <Input
                              type="number"
                              value={advParams.max_tokens}
                              onChange={(e) =>
                                setAdvParams((p) => ({
                                  ...p,
                                  max_tokens: Math.min(32768, Math.max(1, parseInt(e.target.value) || 1)),
                                }))
                              }
                              min={1}
                              max={32768}
                              step={256}
                              className="w-20 h-7 bg-slate-900/50 border-slate-600 text-white text-xs text-right px-2"
                            />
                          </div>
                          <Slider
                            value={[advParams.max_tokens]}
                            onValueChange={([v]) =>
                              setAdvParams((p) => ({ ...p, max_tokens: v }))
                            }
                            min={1}
                            max={32768}
                            step={256}
                            className="py-1"
                          />
                        </div>

                        {/* Frequency Penalty */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label className="text-slate-400 text-xs">frequency_penalty</Label>
                            <Input
                              type="number"
                              value={advParams.frequency_penalty}
                              onChange={(e) =>
                                setAdvParams((p) => ({
                                  ...p,
                                  frequency_penalty: Math.min(2, Math.max(-2, parseFloat(e.target.value) || 0)),
                                }))
                              }
                              min={-2}
                              max={2}
                              step={0.1}
                              className="w-20 h-7 bg-slate-900/50 border-slate-600 text-white text-xs text-right px-2"
                            />
                          </div>
                          <Slider
                            value={[advParams.frequency_penalty]}
                            onValueChange={([v]) =>
                              setAdvParams((p) => ({ ...p, frequency_penalty: v }))
                            }
                            min={-2}
                            max={2}
                            step={0.1}
                            className="py-1"
                          />
                        </div>

                        {/* Presence Penalty */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label className="text-slate-400 text-xs">presence_penalty</Label>
                            <Input
                              type="number"
                              value={advParams.presence_penalty}
                              onChange={(e) =>
                                setAdvParams((p) => ({
                                  ...p,
                                  presence_penalty: Math.min(2, Math.max(-2, parseFloat(e.target.value) || 0)),
                                }))
                              }
                              min={-2}
                              max={2}
                              step={0.1}
                              className="w-20 h-7 bg-slate-900/50 border-slate-600 text-white text-xs text-right px-2"
                            />
                          </div>
                          <Slider
                            value={[advParams.presence_penalty]}
                            onValueChange={([v]) =>
                              setAdvParams((p) => ({ ...p, presence_penalty: v }))
                            }
                            min={-2}
                            max={2}
                            step={0.1}
                            className="py-1"
                          />
                        </div>
                      </>
                    )}
                  </CollapsibleContent>
                </Collapsible>
              )}

              {/* Request Body */}
              {currentEndpoint.method === 'POST' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-slate-300 text-sm">请求体 (JSON)</Label>
                    <button
                      onClick={() => setShowBody(!showBody)}
                      className="text-slate-500 hover:text-white text-xs flex items-center gap-1"
                    >
                      {showBody ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                      {showBody ? '收起' : '展开'}
                    </button>
                  </div>
                  {showBody && (
                    <textarea
                      value={requestBody}
                      onChange={(e) => setRequestBody(e.target.value)}
                      rows={12}
                      className="w-full bg-slate-900/50 border border-slate-600 text-white font-mono text-xs p-3 rounded-lg resize-y focus:outline-none focus:border-emerald-500 transition-colors"
                      spellCheck={false}
                    />
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-2">
                <Button
                  onClick={handleSend}
                  disabled={loading}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" /> 请求中...
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 mr-2" /> 发送请求
                    </>
                  )}
                </Button>
                {loading && (
                  <Button
                    onClick={handleStop}
                    variant="destructive"
                    className="shrink-0"
                  >
                    <StopCircle className="w-4 h-4 mr-2" /> 取消
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Code Generation Card */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader className="p-3 md:p-6 pb-2 md:pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <CardTitle className="text-white text-sm md:text-base flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-400" />
                    代码生成
                  </CardTitle>
                  <div className="flex items-center gap-0.5 ml-2">
                    <button
                      onClick={() => setCodeTab('curl')}
                      className={`px-2 py-0.5 text-xs rounded transition-colors ${
                        codeTab === 'curl'
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      cURL
                    </button>
                    <button
                      onClick={() => setCodeTab('python')}
                      className={`px-2 py-0.5 text-xs rounded transition-colors ${
                        codeTab === 'python'
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      Python
                    </button>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(codeTab === 'python' ? generatePython() : generateCurl())}
                  className="text-slate-400 hover:text-white h-8 w-8 p-0"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <pre className="bg-slate-900/50 border border-slate-700 rounded-lg p-3 text-xs text-slate-300 font-mono overflow-x-auto whitespace-pre-wrap break-all max-h-48 overflow-y-auto">
                {codeTab === 'python' ? generatePython() : generateCurl()}
              </pre>
            </CardContent>
          </Card>
        </div>

        {/* ─── Response Panel ──────────────────────────────────────────────── */}
        <div className="space-y-4">
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader className="p-3 md:p-6 pb-2 md:pb-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 md:gap-3">
                  <CardTitle className="text-white text-sm md:text-base">响应结果</CardTitle>
                  {responseStatus !== null && (
                    <Badge
                      variant="secondary"
                      className={`text-xs px-2 py-0.5 ${
                        responseStatus >= 200 && responseStatus < 300
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-red-500/10 text-red-400 border-red-500/30'
                      }`}
                    >
                      {responseStatus}
                    </Badge>
                  )}
                  {responseTime !== null && (
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {responseTime}ms
                    </span>
                  )}
                  {clientIp && (
                    <Badge
                      variant="secondary"
                      className="text-xs px-2 py-0.5 bg-blue-500/10 text-blue-400 border-blue-500/30 flex items-center gap-1"
                    >
                      <Globe className="w-3 h-3" />
                      {clientIp}
                    </Badge>
                  )}
                </div>
                {(response || streamingText) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => copyToClipboard(streamingText || response)}
                    className="text-slate-400 hover:text-white h-8 w-8 p-0"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0 space-y-3">
              {/* Client IP & Headers Info */}
              {(clientIp || Object.keys(responseHeaders).length > 0) && (
                <div className="bg-slate-700/20 rounded-lg p-2.5 space-y-1.5">
                  {responseHeaders['x-request-id'] && (
                    <div className="flex items-center gap-2 text-xs">
                      <Server className="w-3 h-3 text-blue-400 shrink-0" />
                      <span className="text-slate-400">Request ID:</span>
                      <code className="text-blue-400 font-mono text-[11px]">
                        {responseHeaders['x-request-id']}
                      </code>
                    </div>
                  )}
                  {responseHeaders['x-ratelimit-remaining'] && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-400">Rate Limit Remaining:</span>
                      <code className="text-amber-400 font-mono">
                        {responseHeaders['x-ratelimit-remaining']}
                      </code>
                    </div>
                  )}
                </div>
              )}

              {/* Audio Player */}
              {isTtsEndpoint && audioBlobUrl && (
                <div className="bg-slate-700/20 rounded-lg p-3">
                  <div className="flex items-center gap-3">
                    <Mic className="w-5 h-5 text-amber-400 shrink-0" />
                    <audio controls className="flex-1 h-8" src={audioBlobUrl}>
                      您的浏览器不支持音频播放
                    </audio>
                    <a
                      href={audioBlobUrl}
                      download="tts-output.mp3"
                      className="text-slate-400 hover:text-white transition-colors"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              )}

              {/* Video Task Polling Panel */}
              {isVideoEndpoint && videoTask && (
                <div className="bg-slate-700/20 rounded-lg p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Video className="w-4 h-4 text-rose-400" />
                      <span className="text-white text-sm font-medium">异步任务</span>
                    </div>
                    <Badge
                      variant="secondary"
                      className={`text-xs ${
                        videoTask.status === 'completed' || videoTask.status === 'succeeded' || videoTask.status === 'SUCCESS'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : videoTask.status === 'failed'
                            ? 'bg-red-500/10 text-red-400 border-red-500/30'
                            : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                      }`}
                    >
                      {videoTask.status === 'processing' || videoTask.status === 'PROCESSING'
                        ? '处理中'
                        : videoTask.status === 'completed' || videoTask.status === 'succeeded' || videoTask.status === 'SUCCESS'
                          ? '已完成'
                          : videoTask.status === 'failed' || videoTask.status === 'FAILED'
                            ? '失败'
                            : '等待中'}
                    </Badge>
                  </div>

                  {/* Progress bar */}
                  {(videoTask.status === 'pending' || videoTask.status === 'processing' || videoTask.status === 'PROCESSING') && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>进度</span>
                        <span>{videoTask.progress || 0}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-rose-400 transition-all duration-500"
                          style={{ width: `${videoTask.progress || 0}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <Label className="text-slate-400 text-xs shrink-0">Task ID:</Label>
                    <code className="text-emerald-400 font-mono text-xs bg-slate-900/50 px-2 py-1 rounded break-all flex-1">
                      {videoTask.taskId}
                    </code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copyToClipboard(videoTask.taskId)}
                      className="text-slate-400 hover:text-white h-7 w-7 p-0 shrink-0"
                    >
                      {copied ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    {videoTask.polling ? (
                      <Button
                        onClick={stopPolling}
                        variant="outline"
                        size="sm"
                        className="border-slate-600 text-slate-300 hover:bg-slate-700 text-xs h-8"
                      >
                        <StopCircle className="w-3 h-3 mr-1" /> 停止轮询
                      </Button>
                    ) : (
                      <Button
                        onClick={() => startPolling(videoTask.taskId)}
                        variant="outline"
                        size="sm"
                        className="border-emerald-600 text-emerald-400 hover:bg-emerald-600/10 text-xs h-8"
                        disabled={
                          videoTask.status === 'completed' ||
                          videoTask.status === 'succeeded' ||
                          videoTask.status === 'SUCCESS' ||
                          videoTask.status === 'failed' ||
                          videoTask.status === 'FAILED'
                        }
                      >
                        <RefreshCw className="w-3 h-3 mr-1" /> 查询结果
                      </Button>
                    )}
                    {videoTask.polling && (
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" /> 每 3 秒自动查询...
                      </span>
                    )}
                  </div>

                  {/* Video task result */}
                  {videoTask.result && (
                    <pre className="bg-slate-900/50 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-300 font-mono overflow-x-auto max-h-60 overflow-y-auto whitespace-pre-wrap break-all">
                      <JsonHighlighted text={videoTask.result} />
                    </pre>
                  )}

                  {/* Auto-poll indicator for pending/processing */}
                  {(videoTask.status === 'pending' || videoTask.status === 'processing' || videoTask.status === 'PROCESSING') &&
                    !videoTask.polling && (
                      <p className="text-[11px] text-slate-500">
                        任务创建后已自动开始轮询。也可手动使用{' '}
                        <code className="text-emerald-400/70">GET /api/v1/videos/results/{videoTask.taskId}</code>
                      </p>
                    )}
                </div>
              )}

              {/* Streaming / Response Display */}
              {loading && streamingText ? (
                <div className="bg-slate-900/50 border border-slate-700 rounded-lg p-3 max-h-[500px] overflow-y-auto">
                  <p className="text-slate-300 text-sm whitespace-pre-wrap">{streamingText}</p>
                  <span className="inline-block w-2 h-4 bg-emerald-400 animate-pulse ml-0.5" />
                </div>
              ) : response ? (
                <ScrollArea className="max-h-[500px]">
                  <pre className="bg-slate-900/50 border border-slate-700 rounded-lg p-3 text-xs text-slate-300 font-mono overflow-x-auto whitespace-pre-wrap break-all">
                    <JsonHighlighted text={response} />
                  </pre>
                </ScrollArea>
              ) : streamingText ? (
                <div className="bg-slate-900/50 border border-slate-700 rounded-lg p-3 max-h-[500px] overflow-y-auto">
                  <p className="text-slate-300 text-sm whitespace-pre-wrap">{streamingText}</p>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-slate-500">
                  <FlaskConical className="w-10 h-10 mb-3" />
                  <p className="text-sm">选择接口并发送请求查看结果</p>
                  <p className="text-xs mt-1 text-slate-600">支持 RAG / Web+Chat / 流式 / 异步任务轮询</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Response Headers */}
          {Object.keys(responseHeaders).length > 0 && (
            <Card className="bg-slate-800/50 border-slate-700">
              <CardHeader className="p-3 md:p-6 pb-2 md:pb-3">
                <CardTitle className="text-white text-sm md:text-base flex items-center gap-2">
                  <Server className="w-4 h-4 text-slate-400" />
                  响应头
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
                <div className="bg-slate-900/50 border border-slate-700 rounded-lg p-3 max-h-48 overflow-y-auto">
                  <table className="w-full text-xs">
                    <tbody>
                      {Object.entries(responseHeaders).map(([key, value]) => (
                        <tr key={key} className="border-b border-slate-800 last:border-0">
                          <td className="py-1.5 pr-3 text-emerald-400 font-mono whitespace-nowrap align-top">
                            {key}
                          </td>
                          <td className="py-1.5 text-slate-400 font-mono break-all">{value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
