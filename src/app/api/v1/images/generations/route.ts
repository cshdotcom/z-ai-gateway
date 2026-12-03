import { NextRequest, NextResponse } from 'next/server';
import { imageGenerations, extractClientIp } from '@/lib/zai-proxy';
import { authenticateApiKey, logUsage, incrementQuota } from '@/lib/api-auth';

// POST /api/v1/images/generations - OpenAI-compatible image generation
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error: authError, apiKey } = await authenticateApiKey(request);
  if (authError || !apiKey) return authError ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const body = await request.json();
    const { prompt, model, size, n } = body;

    if (!prompt) {
      return NextResponse.json({ error: { message: 'prompt 不能为空' } }, { status: 400 });
    }

    const modelStr = model || 'dall-e-3';

    const result = await imageGenerations({
      model: modelStr,
      prompt,
      size: size || '1024x1024',
    });

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/images/generations',
      tokensIn: Math.ceil(prompt.length / 4),
      tokensOut: 0,
      model: modelStr,
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
    });

    await incrementQuota(apiKey.id, 1);

    const openaiResponse = {
      created: Math.floor(Date.now() / 1000),
      data: (result.data || []).map((item: { base64?: string; url?: string }) => ({
        ...(item.base64 ? { b64_json: item.base64 } : {}),
        ...(item.url ? { url: item.url } : {}),
      })),
    };

    return NextResponse.json(openaiResponse);
  } catch (error) {
    console.error('Image generation error:', error);
    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/images/generations',
      duration: Date.now() - startTime,
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      clientIp,
    });
    return NextResponse.json({ error: { message: error instanceof Error ? error.message : '图片生成错误' } }, { status: 500 });
  }
}
