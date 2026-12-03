import { NextRequest, NextResponse } from 'next/server';
import { authenticateApiKey, logUsage } from '@/lib/api-auth';
import { webSearch, extractClientIp } from '@/lib/zai-proxy';

// GET /v1/search - Bing Search API compatible format (OData query parameters)
export async function GET(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error, apiKey } = await authenticateApiKey(request);
  if (error || !apiKey) return error ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q') || searchParams.get('query');
    const count = parseInt(searchParams.get('count') || searchParams.get('num') || '10');
    const freshness = searchParams.get('freshness');
    const offset = parseInt(searchParams.get('offset') || '0');
    const mkt = searchParams.get('mkt') || 'zh-cn';
    const safeSearch = searchParams.get('safeSearch') || 'Moderate';
    const textDecorations = searchParams.get('textDecorations') === 'true';
    const textFormat = searchParams.get('textFormat') || 'Raw';

    if (!query) {
      return NextResponse.json(
        { error: { message: 'q (query) 参数不能为空' } },
        { status: 400 }
      );
    }

    let recency_days: number | undefined;
    if (freshness === 'day') recency_days = 1;
    else if (freshness === 'week') recency_days = 7;
    else if (freshness === 'month') recency_days = 30;

    const results = await webSearch({ query, num: count, recency_days });

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/search',
      tokensIn: Math.ceil(query.length / 4),
      tokensOut: 0,
      model: 'web-search',
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
    });

    const searchResults = results as Array<{
      url: string;
      name: string;
      snippet: string;
      host_name?: string;
      rank?: number;
      date?: string;
      favicon?: string;
    }>;

    return NextResponse.json({
      _type: 'SearchResponse',
      queryContext: {
        originalQuery: query,
        alteredQuery: query,
        adultIntent: false,
      },
      webPages: {
        webSearchUrl: '',
        totalEstimatedMatches: searchResults.length,
        value: searchResults.map((item, index) => ({
          id: String(index + offset),
          name: item.name,
          url: item.url,
          thumbnailUrl: '',
          datePublished: item.date || '',
          dateLastCrawled: item.date || '',
          contentUrl: item.url,
          isFamilyFriendly: true,
          displayUrl: item.url,
          snippet: item.snippet,
          datePublishedDisplayText: item.date || '',
          searchTags: [],
          language: mkt,
          isNavigational: false,
          ...(item.host_name ? { siteName: item.host_name } : {}),
        })),
        someResultsRemoved: false,
      },
      rankingResponse: {
        mainline: {
          items: searchResults.map((_, index) => ({
            answerType: 'WebPages',
            resultIndex: index,
          })),
        },
      },
    });
  } catch (err) {
    console.error('Search error:', err);
    await logUsage({
      apiKeyId: apiKey!.id,
      endpoint: '/v1/search',
      duration: Date.now() - startTime,
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
      clientIp,
    });
    return NextResponse.json(
      { error: { message: err instanceof Error ? err.message : '搜索服务错误' } },
      { status: 500 }
    );
  }
}

// POST /v1/search - Also supports POST with JSON body
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error, apiKey } = await authenticateApiKey(request);
  if (error || !apiKey) return error ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const body = await request.json();
    const { query, q, num, count, freshness, recency_days, offset, mkt } = body;
    const searchQuery = query || q;

    if (!searchQuery) {
      return NextResponse.json(
        { error: { message: 'query 不能为空' } },
        { status: 400 }
      );
    }

    let recencyDays = recency_days;
    if (freshness === 'day') recencyDays = 1;
    else if (freshness === 'week') recencyDays = 7;
    else if (freshness === 'month') recencyDays = 30;

    const results = await webSearch({
      query: searchQuery,
      num: num || count || 10,
      recency_days: recencyDays,
    });

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/search',
      tokensIn: Math.ceil(searchQuery.length / 4),
      tokensOut: 0,
      model: 'web-search',
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
    });

    const searchResults = results as Array<{
      url: string;
      name: string;
      snippet: string;
      host_name?: string;
      rank?: number;
      date?: string;
      favicon?: string;
    }>;

    const resultOffset = offset || 0;

    return NextResponse.json({
      _type: 'SearchResponse',
      queryContext: {
        originalQuery: searchQuery,
        alteredQuery: searchQuery,
        adultIntent: false,
      },
      webPages: {
        webSearchUrl: '',
        totalEstimatedMatches: searchResults.length,
        value: searchResults.map((item, index) => ({
          id: String(index + resultOffset),
          name: item.name,
          url: item.url,
          thumbnailUrl: '',
          datePublished: item.date || '',
          dateLastCrawled: item.date || '',
          contentUrl: item.url,
          isFamilyFriendly: true,
          displayUrl: item.url,
          snippet: item.snippet,
          datePublishedDisplayText: item.date || '',
          searchTags: [],
          language: mkt || 'zh-cn',
          isNavigational: false,
          ...(item.host_name ? { siteName: item.host_name } : {}),
        })),
        someResultsRemoved: false,
      },
      rankingResponse: {
        mainline: {
          items: searchResults.map((_, index) => ({
            answerType: 'WebPages',
            resultIndex: index,
          })),
        },
      },
    });
  } catch (err) {
    console.error('Search error:', err);
    await logUsage({
      apiKeyId: apiKey!.id,
      endpoint: '/v1/search',
      duration: Date.now() - startTime,
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
      clientIp,
    });
    return NextResponse.json(
      { error: { message: err instanceof Error ? err.message : '搜索服务错误' } },
      { status: 500 }
    );
  }
}
