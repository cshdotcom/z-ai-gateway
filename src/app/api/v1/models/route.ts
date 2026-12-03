import { NextRequest, NextResponse } from 'next/server';
import { authenticateApiKey } from '@/lib/api-auth';
import { verifyAdminToken, extractBearerToken } from '@/lib/auth';
import { chatCompletions, audioTTS, imageGenerations, videoGenerations, webSearch, pageReader } from '@/lib/zai-proxy';

// Model definitions with capabilities
const MODEL_DEFINITIONS = [
  // Chat models
  { id: 'gpt-4', name: 'GPT-4', type: 'chat', capabilities: ['chat', 'vision'], max_tokens: 8192 },
  { id: 'gpt-4o', name: 'GPT-4o', type: 'chat', capabilities: ['chat', 'vision'], max_tokens: 128000 },
  { id: 'gpt-4o-mini', name: 'GPT-4o Mini', type: 'chat', capabilities: ['chat', 'vision'], max_tokens: 128000 },
  { id: 'gpt-4-turbo', name: 'GPT-4 Turbo', type: 'chat', capabilities: ['chat', 'vision'], max_tokens: 128000 },
  { id: 'gpt-3.5-turbo', name: 'GPT-3.5 Turbo', type: 'chat', capabilities: ['chat'], max_tokens: 16385 },
  { id: 'claude-3-5-sonnet', name: 'Claude 3.5 Sonnet', type: 'chat', capabilities: ['chat', 'vision'], max_tokens: 200000 },
  { id: 'claude-3-opus', name: 'Claude 3 Opus', type: 'chat', capabilities: ['chat', 'vision'], max_tokens: 200000 },
  { id: 'deepseek-chat', name: 'DeepSeek Chat', type: 'chat', capabilities: ['chat'], max_tokens: 65536 },
  { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner', type: 'chat', capabilities: ['chat', 'reasoning'], max_tokens: 65536 },
  { id: 'glm-4', name: 'GLM-4', type: 'chat', capabilities: ['chat', 'vision'], max_tokens: 128000 },
  { id: 'glm-4-flash', name: 'GLM-4 Flash', type: 'chat', capabilities: ['chat'], max_tokens: 128000 },
  // Image models
  { id: 'dall-e-3', name: 'DALL-E 3', type: 'image', capabilities: ['image-generation'], max_tokens: 0 },
  { id: 'cogview-4', name: 'CogView-4', type: 'image', capabilities: ['image-generation'], max_tokens: 0 },
  // Audio models
  { id: 'tts-1', name: 'TTS 1', type: 'audio', capabilities: ['tts'], max_tokens: 0 },
  { id: 'tts-1-hd', name: 'TTS 1 HD', type: 'audio', capabilities: ['tts'], max_tokens: 0 },
  { id: 'whisper-1', name: 'Whisper 1', type: 'audio', capabilities: ['asr'], max_tokens: 0 },
  // Video models
  { id: 'cogvideox-2', name: 'CogVideoX-2', type: 'video', capabilities: ['video-generation'], max_tokens: 0 },
  // Search models
  { id: 'web-search', name: 'Web Search', type: 'search', capabilities: ['web-search'], max_tokens: 0 },
  { id: 'page-reader', name: 'Page Reader', type: 'search', capabilities: ['page-reader'], max_tokens: 0 },
];

// Helper: authenticate with either API key or admin JWT token
async function authenticateRequest(request: NextRequest, options?: { checkQuota?: boolean; checkRateLimit?: boolean }) {
  // Try API key auth first
  const apiKeyResult = await authenticateApiKey(request, options);
  if (apiKeyResult.apiKey) {
    return { authType: 'apikey' as const, apiKeyId: apiKeyResult.apiKey.id, isAdmin: false };
  }

  // Fall back to admin JWT token
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (token && verifyAdminToken(token)) {
    return { authType: 'admin' as const, apiKeyId: null, isAdmin: true };
  }

  // Neither worked
  return { authType: 'none' as const, apiKeyId: null, isAdmin: false, error: apiKeyResult.error };
}

// GET /v1/models - List models (OpenAI compatible)
export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, {
    checkQuota: false,
    checkRateLimit: false,
  });

  // 认证完全失败（无效密钥且非管理员）时返回 401
  if (auth.authType === 'none' && auth.error) {
    return auth.error;
  }

  const isAuthenticated = auth.authType !== 'none';
  const now = Math.floor(Date.now() / 1000);

  const data = MODEL_DEFINITIONS.map((m) => ({
    id: m.id,
    object: 'model' as const,
    created: now,
    owned_by: 'zai-gateway',
    permission: [],
    root: m.id,
    parent: null,
    ...(isAuthenticated ? {
      type: m.type,
      capabilities: m.capabilities,
      max_tokens: m.max_tokens,
    } : {}),
  }));

  return NextResponse.json({
    object: 'list',
    data,
  });
}

// POST /v1/models - Test if a model is available (requires auth)
// Supports both API key and admin JWT token authentication
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const auth = await authenticateRequest(request);

  if (auth.authType === 'none') {
    return auth.error!;
  }

  // For admin auth, find an active API key for usage logging
  // Model testing uses skipPolicies so the API key's group doesn't matter
  let effectiveApiKeyId: string | null = auth.apiKeyId;
  if (auth.isAdmin && !effectiveApiKeyId) {
    const { db } = await import('@/lib/db');
    const anyActiveKey = await db.apiKey.findFirst({ where: { isActive: true } });
    if (anyActiveKey) {
      effectiveApiKeyId = anyActiveKey.id;
    }
  }

  try {
    const body = await request.json();
    const { model, test_prompt, test_type } = body;

    if (!model) {
      return NextResponse.json(
        { error: { message: '请指定要检测的模型' } },
        { status: 400 }
      );
    }

    const modelDef = MODEL_DEFINITIONS.find(m => m.id === model);
    if (!modelDef) {
      return NextResponse.json({
        model,
        available: false,
        error: '模型不在已知列表中',
        known_models: MODEL_DEFINITIONS.map(m => m.id),
      });
    }

    // Determine test type from model type or explicit test_type
    const effectiveType = test_type || modelDef.type;

    if (effectiveType === 'chat' || modelDef.type === 'chat') {
      // Test chat model - skipPolicies since this is a system health check
      try {
        const testMessages = test_prompt
          ? [{ role: 'user' as const, content: test_prompt }]
          : [{ role: 'user' as const, content: 'Hi' }];

        const result = await chatCompletions({
          model,
          messages: testMessages,
          stream: false,
          max_tokens: 10,
        }, effectiveApiKeyId, { skipPolicies: true });

        const response = result as Record<string, unknown>;
        const hasContent = response.choices && Array.isArray(response.choices);

        return NextResponse.json({
          model,
          available: true,
          type: modelDef.type,
          capabilities: modelDef.capabilities,
          max_tokens: modelDef.max_tokens,
          latency_ms: Date.now() - startTime,
          test_result: hasContent ? 'ok' : 'unexpected_format',
        });
      } catch (testErr) {
        return NextResponse.json({
          model,
          available: false,
          type: modelDef.type,
          capabilities: modelDef.capabilities,
          error: testErr instanceof Error ? testErr.message : String(testErr),
          latency_ms: Date.now() - startTime,
        });
      }
    } else if (effectiveType === 'image') {
      try {
        const result = await imageGenerations({
          model,
          prompt: test_prompt || 'a red circle on white background',
          size: '1024x1024',
        });
        return NextResponse.json({
          model,
          available: true,
          type: modelDef.type,
          capabilities: modelDef.capabilities,
          latency_ms: Date.now() - startTime,
          test_result: 'ok',
        });
      } catch (testErr) {
        return NextResponse.json({
          model,
          available: false,
          type: modelDef.type,
          capabilities: modelDef.capabilities,
          error: testErr instanceof Error ? testErr.message : String(testErr),
          latency_ms: Date.now() - startTime,
        });
      }
    } else if (effectiveType === 'audio' || effectiveType === 'tts') {
      // Test TTS model - use Z AI compatible voice
      try {
        const result = await audioTTS({
          model,
          input: test_prompt || '测试',
          voice: 'male-1',
        });
        return NextResponse.json({
          model,
          available: true,
          type: modelDef.type,
          capabilities: modelDef.capabilities,
          latency_ms: Date.now() - startTime,
          test_result: 'ok',
        });
      } catch (testErr) {
        return NextResponse.json({
          model,
          available: false,
          type: modelDef.type,
          capabilities: modelDef.capabilities,
          error: testErr instanceof Error ? testErr.message : String(testErr),
          latency_ms: Date.now() - startTime,
        });
      }
    } else if (effectiveType === 'asr') {
      // ASR requires audio input - just verify model is in the list
      return NextResponse.json({
        model,
        available: true,
        type: modelDef.type,
        capabilities: modelDef.capabilities,
        latency_ms: Date.now() - startTime,
        test_result: 'ok',
        note: 'ASR 模型需要音频输入，仅验证模型可用性',
      });
    } else if (effectiveType === 'video') {
      try {
        const result = await videoGenerations({
          model,
          prompt: test_prompt || 'a beautiful sunset',
          quality: 'speed',
          with_audio: false,
        });
        return NextResponse.json({
          model,
          available: true,
          type: modelDef.type,
          capabilities: modelDef.capabilities,
          latency_ms: Date.now() - startTime,
          test_result: 'ok',
          note: '视频生成是异步任务，仅验证接口可用性',
        });
      } catch (testErr) {
        return NextResponse.json({
          model,
          available: false,
          type: modelDef.type,
          capabilities: modelDef.capabilities,
          error: testErr instanceof Error ? testErr.message : String(testErr),
          latency_ms: Date.now() - startTime,
        });
      }
    } else if (effectiveType === 'search') {
      try {
        // Test both web-search and page-reader
        if (model === 'page-reader') {
          const result = await pageReader({ url: 'https://example.com' });
        } else {
          const result = await webSearch({ query: test_prompt || 'test', num: 1 });
        }
        return NextResponse.json({
          model,
          available: true,
          type: modelDef.type,
          capabilities: modelDef.capabilities,
          latency_ms: Date.now() - startTime,
          test_result: 'ok',
        });
      } catch (testErr) {
        return NextResponse.json({
          model,
          available: false,
          type: modelDef.type,
          capabilities: modelDef.capabilities,
          error: testErr instanceof Error ? testErr.message : String(testErr),
          latency_ms: Date.now() - startTime,
        });
      }
    }

    // Default: return model info
    return NextResponse.json({
      model,
      available: true,
      type: modelDef.type,
      capabilities: modelDef.capabilities,
      max_tokens: modelDef.max_tokens,
      note: '未指定测试类型，仅返回模型信息',
    });
  } catch (err) {
    return NextResponse.json(
      { error: { message: err instanceof Error ? err.message : '模型检测错误' } },
      { status: 500 }
    );
  }
}
