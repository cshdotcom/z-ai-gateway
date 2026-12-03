import { NextRequest, NextResponse } from 'next/server';
import { audioASR, extractClientIp } from '@/lib/zai-proxy';
import { authenticateApiKey, logUsage } from '@/lib/api-auth';

// POST /api/v1/audio/transcriptions - OpenAI-compatible ASR
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error: authError, apiKey } = await authenticateApiKey(request);
  if (authError || !apiKey) return authError ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const model = (formData.get('model') as string) || 'whisper-1';

    if (!file) {
      return NextResponse.json({ error: { message: '缺少音频文件' } }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');

    const result = await audioASR({
      model,
      file_base64: base64,
    });

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/audio/transcriptions',
      tokensIn: 0,
      tokensOut: 0,
      model,
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
    });

    return NextResponse.json({
      text: result.text || result.result || '',
      ...result,
    });
  } catch (error) {
    console.error('ASR error:', error);
    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/audio/transcriptions',
      duration: Date.now() - startTime,
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      clientIp,
    });
    return NextResponse.json({ error: { message: error instanceof Error ? error.message : 'ASR 服务错误' } }, { status: 500 });
  }
}
