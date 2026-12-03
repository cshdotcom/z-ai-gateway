import { NextRequest, NextResponse } from 'next/server';
import { authenticateApiKey, logUsage, incrementQuota, extractClientIp } from '@/lib/api-auth';
import { imageEdit } from '@/lib/zai-proxy';

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error, apiKey } = await authenticateApiKey(request);
  if (error || !apiKey) return error ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const body = await request.json();
    const { prompt, model, image, size } = body;

    if (!prompt) {
      return NextResponse.json(
        { error: { message: 'prompt 不能为空' } },
        { status: 400 }
      );
    }
    if (!image) {
      return NextResponse.json(
        { error: { message: 'image 不能为空，请提供源图片（URL 或 base64）' } },
        { status: 400 }
      );
    }

    const result = await imageEdit({
      model: model || 'dall-e-3',
      prompt,
      image,
      size: size || '1024x1024',
    });

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/images/edits',
      tokensIn: Math.ceil(prompt.length / 4),
      tokensOut: 0,
      model: model || 'dall-e-3',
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
  } catch (err) {
    console.error('Image edit error:', err);
    await logUsage({
      apiKeyId: apiKey!.id,
      endpoint: '/v1/images/edits',
      duration: Date.now() - startTime,
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
      clientIp,
    });
    return NextResponse.json(
      { error: { message: err instanceof Error ? err.message : '图片编辑错误' } },
      { status: 500 }
    );
  }
}
