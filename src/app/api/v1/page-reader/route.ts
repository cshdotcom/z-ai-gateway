import { NextRequest, NextResponse } from 'next/server';
import { authenticateApiKey, logUsage } from '@/lib/api-auth';
import { pageReader, extractClientIp } from '@/lib/zai-proxy';

// GET /v1/page-reader?url=xxx - Bing-compatible GET format
export async function GET(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error, apiKey } = await authenticateApiKey(request);
  if (error || !apiKey) return error ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const { searchParams } = new URL(request.url);
    const url = searchParams.get('url');

    if (!url) {
      return NextResponse.json(
        { error: { message: 'url 参数不能为空' } },
        { status: 400 }
      );
    }

    const result = await pageReader({ url });

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/page-reader',
      tokensIn: 0,
      tokensOut: 0,
      model: 'page-reader',
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
    });

    const pageData = ((result as unknown as Record<string, unknown>)?.data as Record<string, unknown>) || result;

    return NextResponse.json({
      _type: 'PageReaderResponse',
      url,
      ...(typeof pageData === 'object' && pageData !== null ? {
        title: pageData.title || '',
        content: pageData.html || '',
        publishedTime: pageData.publishedTime || '',
        usage: pageData.usage || { tokens: 0 },
      } : {
        content: result,
      }),
    });
  } catch (err) {
    console.error('Page reader error:', err);
    await logUsage({
      apiKeyId: apiKey!.id,
      endpoint: '/v1/page-reader',
      duration: Date.now() - startTime,
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
      clientIp,
    });
    return NextResponse.json(
      { error: { message: err instanceof Error ? err.message : '网页读取错误' } },
      { status: 500 }
    );
  }
}

// POST /v1/page-reader - JSON body format
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error, apiKey } = await authenticateApiKey(request);
  if (error || !apiKey) return error ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const body = await request.json();
    const { url } = body;

    if (!url) {
      return NextResponse.json(
        { error: { message: 'url 不能为空' } },
        { status: 400 }
      );
    }

    const result = await pageReader({ url });

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/page-reader',
      tokensIn: 0,
      tokensOut: 0,
      model: 'page-reader',
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
    });

    const pageData = ((result as unknown as Record<string, unknown>)?.data as Record<string, unknown>) || result;

    return NextResponse.json({
      _type: 'PageReaderResponse',
      url,
      ...(typeof pageData === 'object' && pageData !== null ? {
        title: pageData.title || '',
        content: pageData.html || '',
        publishedTime: pageData.publishedTime || '',
        usage: pageData.usage || { tokens: 0 },
      } : {
        content: result,
      }),
    });
  } catch (err) {
    console.error('Page reader error:', err);
    await logUsage({
      apiKeyId: apiKey!.id,
      endpoint: '/v1/page-reader',
      duration: Date.now() - startTime,
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
      clientIp,
    });
    return NextResponse.json(
      { error: { message: err instanceof Error ? err.message : '网页读取错误' } },
      { status: 500 }
    );
  }
}
