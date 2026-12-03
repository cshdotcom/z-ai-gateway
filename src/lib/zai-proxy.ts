import { db } from './db';
import fs from 'fs/promises';
import path from 'path';
import ZAI from 'z-ai-web-dev-sdk';

// 配置缓存
let cachedConfig: {
  id: string;
  baseUrl: string;
  apiKey: string;
  token: string;
  userId: string;
  chatId: string;
  compatibilityMode: boolean;
} | null = null;
let configCacheTime = 0;
const CONFIG_CACHE_TTL = 30000; // 30 秒

async function getActiveConfig() {
  const now = Date.now();
  if (cachedConfig && now - configCacheTime < CONFIG_CACHE_TTL) {
    return cachedConfig;
  }
  // 多个 active 时取最新创建的（管理面板创建新配置时会互斥撤销旧的，
  // 但历史数据可能并存 —— 取最新保证用户刚保存的配置立即生效）
  const config = await db.sdkConfig.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'desc' },
  });
  if (!config) {
    // 兜底兼容模式：未配置任何 SDK 时直接使用部署环境内置的 Z.AI SDK 配置
    // （ZAI 平台等环境会自动注入 .z-ai-config），让网关开箱即用。
    return {
      id: 'compat',
      baseUrl: '',
      apiKey: '',
      token: '',
      userId: '',
      chatId: '',
      compatibilityMode: true,
    };
  }
  cachedConfig = {
    id: config.id,
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    token: config.token,
    userId: config.userId,
    chatId: config.chatId,
    compatibilityMode: config.compatibilityMode,
  };
  configCacheTime = now;
  return cachedConfig;
}

export function clearConfigCache() {
  cachedConfig = null;
  configCacheTime = 0;
}

// ZAI 实例缓存 - 避免每次请求都重新创建
let cachedZai: ZAI | null = null;
let zaiConfigHash = '';

// 网关自写配置文件的标记字段：用于兼容模式下识别并清除自己写过的脏配置，
// 避免覆盖部署环境注入的 .z-ai-config（SDK 按 cwd → home → /etc 优先级读取）
const MANAGED_BY = 'z-ai-gateway';

// 获取 ZAI 实例（带缓存）
// - compatibilityMode=true（或未填 baseUrl/apiKey）→ 兼容模式：
//   不写任何配置文件，直接使用部署环境内置的 Z.AI SDK 配置
// - 否则 → 把 SdkConfig 写入 .z-ai-config 供 SDK 读取
async function getZaiInstance() {
  const config = await getActiveConfig();
  const useCompat =
    config.compatibilityMode || (!config.baseUrl && !config.apiKey);
  const configHash = useCompat
    ? 'compat'
    : `${config.baseUrl}:${config.apiKey}:${config.token}:${config.userId}:${config.chatId}`;

  // 如果配置没变，复用 ZAI 实例
  if (cachedZai && zaiConfigHash === configHash) {
    return cachedZai;
  }

  const configPath = path.join(process.cwd(), '.z-ai-config');

  if (useCompat) {
    // 兼容模式：清除网关此前写过的脏配置（带 managedBy 标记的才删，
    // 不动部署环境自己的配置文件），让 SDK 按 cwd → home → /etc 找到环境配置
    try {
      const raw = await fs.readFile(configPath, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && parsed.managedBy === MANAGED_BY) {
        await fs.rm(configPath, { force: true });
      }
    } catch {
      /* 文件不存在或不可读 —— 无需处理 */
    }
    try {
      cachedZai = await ZAI.create();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `兼容模式启动失败：部署环境中未找到可用的 .z-ai-config（SDK 按 项目目录 → 用户目录 → /etc 顺序查找）。` +
          `请在 ZAI 平台环境内部署（自动注入），或在管理面板的 SDK 配置中关闭兼容模式并手动填写 baseUrl/apiKey。原始错误：${msg}`
      );
    }
    zaiConfigHash = configHash;
    return cachedZai;
  }

  const configData = {
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    token: config.token,
    userId: config.userId,
    chatId: config.chatId,
    managedBy: MANAGED_BY,
  };
  await fs.writeFile(configPath, JSON.stringify(configData, null, 2), 'utf-8');
  cachedZai = await ZAI.create();
  zaiConfigHash = configHash;
  return cachedZai;
}

// API 密钥信息（包含分组信息）
export interface ApiKeyInfo {
  id: string;
  key: string;
  name: string;
  isActive: boolean;
  compatibilityMode: boolean;
  groupId: string | null;
  group: {
    id: string;
    name: string;
    isActive: boolean;
    systemPrompt: string;
  } | null;
}

// 获取 API 密钥及其分组信息
export async function getApiKeyInfo(apiKeyId: string): Promise<ApiKeyInfo | null> {
  const apiKey = await db.apiKey.findUnique({
    where: { id: apiKeyId },
    include: {
      group: {
        select: {
          id: true,
          name: true,
          isActive: true,
          systemPrompt: true,
        },
      },
    },
  });

  if (!apiKey) return null;

  return {
    id: apiKey.id,
    key: apiKey.key,
    name: apiKey.name,
    isActive: apiKey.isActive,
    compatibilityMode: apiKey.compatibilityMode,
    groupId: apiKey.groupId,
    group: apiKey.group ? {
      id: apiKey.group.id,
      name: apiKey.group.name,
      isActive: apiKey.group.isActive,
      systemPrompt: apiKey.group.systemPrompt,
    } : null,
  };
}

// 获取 API 密钥的安全策略
// 关键逻辑：只有属于用户组且用户组激活的 API 密钥才会应用策略
// 不属于任何用户组的 API 密钥（管理员自用）不受任何策略限制
async function getSecurityPolicies(apiKeyId: string): Promise<{ prepend: string; append: string; system: string; constraints: string[] }> {
  const result: { prepend: string; append: string; system: string; constraints: string[] } = {
    prepend: '',
    append: '',
    system: '',
    constraints: [],
  };

  try {
    const apiKey = await db.apiKey.findUnique({
      where: { id: apiKeyId },
      include: {
        group: {
          include: {
            policies: {
              where: { isActive: true },
              orderBy: { priority: 'desc' },
            },
          },
        },
      },
    });

    // 不属于任何用户组的 API 密钥 → 不受策略限制（管理员自用密钥）
    if (!apiKey?.groupId) return result;

    // 用户组不存在或未激活 → 不应用策略
    if (!apiKey.group || !apiKey.group.isActive) return result;

    // 添加分组的系统提示词
    if (apiKey.group.systemPrompt) {
      result.system = apiKey.group.systemPrompt;
    }

    // 处理各个策略
    for (const policy of apiKey.group.policies) {
      switch (policy.type) {
        case 'prepend':
          result.prepend += (result.prepend ? '\n' : '') + policy.content;
          break;
        case 'append':
          result.append += (result.append ? '\n' : '') + policy.content;
          break;
        case 'system':
          result.system += (result.system ? '\n' : '') + policy.content;
          break;
        case 'constraint':
          result.constraints.push(policy.content);
          break;
      }
    }
  } catch (err) {
    console.error('获取安全策略失败:', err);
  }

  return result;
}

// Chat Completions - 返回流式 Response 或非流式 JSON
interface VisionContentItem {
  type: string;
  text?: string;
  image_url?: { url: string };
  video_url?: { url: string };
}

interface ChatMessage {
  role: string;
  content: string | VisionContentItem[];
}

interface ChatCompletionBody {
  model?: string;
  messages: ChatMessage[];
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  thinking?: Record<string, unknown>;
  [key: string]: unknown;
}

// 聊天选项
export interface ChatCompletionOptions {
  skipPolicies?: boolean; // 跳过安全策略（用于模型检测等内部调用）
}

export async function chatCompletions(body: ChatCompletionBody, apiKeyId?: string | null, options?: ChatCompletionOptions) {
  const zai = await getZaiInstance();

  // 安全策略应用逻辑：
  // - 没有 apiKeyId（内部调用/模型检测）→ 不应用策略
  // - 有 apiKeyId 且 skipPolicies → 不应用策略
  // - 有 apiKeyId 且属于用户组 → 应用策略
  // - 有 apiKeyId 但不属于用户组（管理员自用）→ 不应用策略
  let messages = body.messages;
  if (apiKeyId && !options?.skipPolicies) {
    const policies = await getSecurityPolicies(apiKeyId);
    if (policies.prepend || policies.append || policies.system || policies.constraints.length > 0) {
      messages = applyPoliciesToMessages(messages, policies);
    }
  }

  // 检查是否有消息包含多模态内容（视觉）
  const hasVision = messages.some(m =>
    Array.isArray(m.content) && m.content.some(c => c.type === 'image_url' || c.type === 'video_url')
  );

  const params: Record<string, unknown> = {
    model: body.model || 'gpt-4',
    messages,
    stream: body.stream,
  };

  // 微调参数
  if (body.temperature !== undefined) params.temperature = body.temperature;
  if (body.max_tokens !== undefined) params.max_tokens = body.max_tokens;
  if (body.top_p !== undefined) params.top_p = body.top_p;
  if (body.frequency_penalty !== undefined) params.frequency_penalty = body.frequency_penalty;
  if (body.presence_penalty !== undefined) params.presence_penalty = body.presence_penalty;
  if (body.thinking) params.thinking = body.thinking;

  if (hasVision) {
    return zai.chat.completions.createVision({
      model: (body.model || 'gpt-4') as string,
      messages: messages as Parameters<typeof zai.chat.completions.createVision>[0]['messages'],
      stream: body.stream,
    });
  }

  return zai.chat.completions.create({
    model: body.model,
    messages: messages as Parameters<typeof zai.chat.completions.create>[0]['messages'],
    stream: body.stream,
    temperature: body.temperature,
    max_tokens: body.max_tokens,
    thinking: (body.thinking || { type: 'disabled' }) as { type: 'enabled' | 'disabled' },
  });
}

// 应用安全策略到聊天消息
function applyPoliciesToMessages(
  messages: ChatMessage[],
  policies: { prepend: string; append: string; system: string; constraints: string[] }
): ChatMessage[] {
  if (!policies.prepend && !policies.append && !policies.system && policies.constraints.length === 0) {
    return messages;
  }

  const result = [...messages];

  // 构建系统提示词附加内容
  const systemAdditions: string[] = [];
  if (policies.system) systemAdditions.push(policies.system);
  if (policies.constraints.length > 0) {
    systemAdditions.push('安全约束：\n' + policies.constraints.map((c, i) => `${i + 1}. ${c}`).join('\n'));
  }

  // 查找或创建系统消息
  const systemIndex = result.findIndex(m => m.role === 'system');
  if (systemAdditions.length > 0) {
    const systemContent = systemAdditions.join('\n\n');
    if (systemIndex >= 0) {
      const existingContent = typeof result[systemIndex].content === 'string'
        ? result[systemIndex].content as string
        : '';
      result[systemIndex] = {
        ...result[systemIndex],
        content: existingContent + '\n\n' + systemContent,
      };
    } else {
      result.unshift({ role: 'system', content: systemContent });
    }
  }

  // 将 prepend 添加到第一条用户消息前面
  if (policies.prepend && result.length > 0) {
    const firstUserIdx = result.findIndex(m => m.role === 'user');
    if (firstUserIdx >= 0) {
      const msg = result[firstUserIdx];
      if (typeof msg.content === 'string') {
        result[firstUserIdx] = { ...msg, content: policies.prepend + '\n' + msg.content };
      }
    }
  }

  // 将 append 添加到最后一条用户消息后面
  if (policies.append && result.length > 0) {
    const lastUserIdx = result.map((m, i) => ({ m, i })).filter(x => x.m.role === 'user').pop();
    if (lastUserIdx) {
      const msg = result[lastUserIdx.i];
      if (typeof msg.content === 'string') {
        result[lastUserIdx.i] = { ...msg, content: msg.content as string + '\n' + policies.append };
      }
    }
  }

  return result;
}

// RAG 模式：先搜索，再用搜索结果作为上下文聊天
export async function ragChatCompletions(body: {
  query: string;
  model?: string;
  messages?: ChatMessage[];
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  searchNum?: number;
  systemPrompt?: string;
}, apiKeyId?: string | null, options?: ChatCompletionOptions) {
  const zai = await getZaiInstance();

  // 第一步：网络搜索
  const searchResults = await zai.functions.invoke('web_search', {
    query: body.query,
    num: body.searchNum || 5,
  }) as Array<{ name: string; url: string; snippet: string }>;

  // 第二步：从搜索结果构建上下文
  const contextText = searchResults.map((r, i) =>
    `[${i + 1}] ${r.name}\n来源: ${r.url}\n${r.snippet}`
  ).join('\n\n');

  // 第三步：构建带有搜索上下文的消息
  const systemMsg = body.systemPrompt || '你是一个有用的AI助手。请根据以下搜索结果回答用户的问题。如果搜索结果不足以回答问题，请说明并基于自己的知识回答。';
  const contextMsg = `搜索结果：\n${contextText}\n\n用户问题：${body.query}`;

  const messages: ChatMessage[] = [
    { role: 'system', content: systemMsg },
    ...(body.messages || []),
    { role: 'user', content: contextMsg },
  ];

  return chatCompletions({
    model: body.model,
    messages,
    stream: body.stream,
    temperature: body.temperature,
    max_tokens: body.max_tokens,
    top_p: body.top_p,
    frequency_penalty: body.frequency_penalty,
    presence_penalty: body.presence_penalty,
  }, apiKeyId, options);
}

// Web+Chat 模式：实时结合网络搜索与聊天
export async function webChatCompletions(body: {
  query: string;
  model?: string;
  messages?: ChatMessage[];
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  searchNum?: number;
}, apiKeyId?: string | null, options?: ChatCompletionOptions) {
  const zai = await getZaiInstance();

  // 同时搜索和聊天
  const searchPromise = zai.functions.invoke('web_search', {
    query: body.query,
    num: body.searchNum || 5,
  });

  // 构建带有联网搜索指令的消息
  const systemMsg = '你是一个有用的AI助手，具有联网搜索能力。用户可能会问你时事问题，请基于搜索结果和你的知识综合回答。';
  const messages: ChatMessage[] = [
    { role: 'system', content: systemMsg },
    ...(body.messages || []),
    { role: 'user', content: body.query },
  ];

  // 获取搜索结果
  const searchResults = await searchPromise as Array<{ name: string; url: string; snippet: string }>;
  const contextText = searchResults.map((r, i) =>
    `[${i + 1}] ${r.name}\n${r.snippet}\n来源: ${r.url}`
  ).join('\n\n');

  // 在用户查询前插入搜索上下文作为系统消息
  messages.splice(messages.length - 1, 0, {
    role: 'system',
    content: `联网搜索结果：\n${contextText}`,
  });

  return chatCompletions({
    model: body.model,
    messages,
    stream: body.stream,
    temperature: body.temperature,
    max_tokens: body.max_tokens,
    top_p: body.top_p,
    frequency_penalty: body.frequency_penalty,
    presence_penalty: body.presence_penalty,
  }, apiKeyId, options);
}

// Z AI SDK 支持的 TTS 音色列表
const VALID_VOICES = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'] as const;
const ZAI_VOICES = ['male-1', 'female-1', 'male-2', 'female-2', 'male-3', 'female-3'] as const;

// 音频 TTS
export async function audioTTS(body: {
  model?: string;
  input: string;
  voice?: string;
  response_format?: string;
  speed?: number;
}) {
  const zai = await getZaiInstance();
  // Z AI SDK 的 TTS 音色与 OpenAI 不同，需要映射
  let voice = body.voice || 'male-1';
  // 如果是 OpenAI 格式的音色名，映射到 Z AI 格式
  if ((VALID_VOICES as readonly string[]).includes(voice)) {
    const voiceMap: Record<string, string> = {
      'alloy': 'male-1',
      'echo': 'male-2',
      'fable': 'male-3',
      'onyx': 'male-1',
      'nova': 'female-1',
      'shimmer': 'female-2',
    };
    voice = voiceMap[voice] || 'male-1';
  }
  return zai.audio.tts.create({
    ...body,
    voice,
  });
}

// 音频 ASR
export async function audioASR(body: {
  model?: string;
  file?: string;
  file_base64?: string;
}) {
  const zai = await getZaiInstance();
  return zai.audio.asr.create(body);
}

// 图片生成
export async function imageGenerations(body: {
  model?: string;
  prompt: string;
  size?: string;
  n?: number;
}) {
  const zai = await getZaiInstance();
  return zai.images.generations.create(body as Parameters<typeof zai.images.generations.create>[0]);
}

// 图片编辑
export async function imageEdit(body: {
  model?: string;
  prompt: string;
  image?: string;
  size?: string;
}) {
  const zai = await getZaiInstance();
  return zai.images.generations.edit(body as Parameters<typeof zai.images.generations.edit>[0]);
}

// 视频生成
export async function videoGenerations(body: {
  model?: string;
  prompt?: string;
  image_url?: string | string[];
  quality?: string;
  with_audio?: boolean;
  watermark_enabled?: boolean;
  size?: string;
  fps?: number;
  duration?: number;
}) {
  const zai = await getZaiInstance();
  return zai.video.generations.create(body as Parameters<typeof zai.video.generations.create>[0]);
}

// 查询异步任务结果
export async function queryAsyncResult(taskId: string) {
  const zai = await getZaiInstance();
  return zai.async.result.query(taskId);
}

// 网络搜索
export async function webSearch(args: { query: string; num?: number; recency_days?: number }) {
  const zai = await getZaiInstance();
  return zai.functions.invoke('web_search', args);
}

// 页面读取
export async function pageReader(args: { url: string }) {
  const zai = await getZaiInstance();
  return zai.functions.invoke('page_reader', args);
}

// 通用函数调用 - 支持所有 z-ai-web-dev-sdk functions
export async function functionsInvoke(functionName: string, args: Record<string, unknown>) {
  const zai = await getZaiInstance();
  return zai.functions.invoke(
    functionName as Parameters<typeof zai.functions.invoke>[0],
    args as unknown as Parameters<typeof zai.functions.invoke>[1]
  );
}

// 获取可用的函数/技能列表
export async function getAvailableFunctions(): Promise<Array<{ name: string; description: string; parameters: Record<string, unknown> }>> {
  return [
    {
      name: 'web_search',
      description: '网络搜索 - 搜索互联网获取最新信息，返回搜索结果列表',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '搜索关键词' },
          num: { type: 'number', description: '返回结果数量，默认10' },
          recency_days: { type: 'number', description: '搜索最近多少天内的结果' },
        },
        required: ['query'],
      },
    },
    {
      name: 'page_reader',
      description: '网页内容提取 - 读取指定URL的网页内容，提取标题、正文等信息',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: '要读取的网页URL' },
        },
        required: ['url'],
      },
    },
  ];
}

// 从请求头中提取客户端 IP
export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim();
  }
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) {
    return cfIp.trim();
  }
  return 'unknown';
}
