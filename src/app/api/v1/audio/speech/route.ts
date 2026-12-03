import { NextRequest, NextResponse } from 'next/server';
import { audioTTS, extractClientIp } from '@/lib/zai-proxy';
import { authenticateApiKey, logUsage, incrementQuota } from '@/lib/api-auth';

// POST /api/v1/audio/speech - OpenAI-compatible TTS
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error: authError, apiKey } = await authenticateApiKey(request);
  if (authError || !apiKey) return authError ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const body = await request.json();
    const { input, voice, model, response_format, speed } = body;

    if (!input) {
      return NextResponse.json({ error: { message: 'input 不能为空' } }, { status: 400 });
    }

    // voice 参数通过 audioTTS 内部自动映射
    const response = await audioTTS({
      model: model || 'tts-1',
      input,
      voice: voice || 'alloy',
      response_format,
      speed: speed || 1,
    });

    // 处理响应 - 可能是 ArrayBuffer 或 Response 对象
    let audioBuffer: ArrayBuffer;
    let contentType = 'audio/mpeg';

    if (response instanceof Response) {
      contentType = response.headers.get('content-type') || 'audio/mpeg';
      audioBuffer = await response.arrayBuffer();
    } else if (response instanceof ArrayBuffer) {
      audioBuffer = response;
    } else if (response && typeof response === 'object' && 'arrayBuffer' in response) {
      // Response-like object
      const resp = response as Response;
      contentType = resp.headers?.get('content-type') || 'audio/mpeg';
      audioBuffer = await resp.arrayBuffer();
    } else {
      // 未知格式，尝试转为 JSON
      return NextResponse.json(response);
    }

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/audio/speech',
      tokensIn: Math.ceil(input.length / 4),
      tokensOut: 0,
      model: model || 'tts-1',
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
    });

    await incrementQuota(apiKey.id, Math.ceil(input.length / 4));

    return new Response(audioBuffer, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(audioBuffer.byteLength),
      },
    });
  } catch (error) {
    console.error('TTS error:', error);
    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/audio/speech',
      duration: Date.now() - startTime,
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      clientIp,
    });
    return NextResponse.json({ error: { message: error instanceof Error ? error.message : 'TTS 服务错误' } }, { status: 500 });
  }
}
