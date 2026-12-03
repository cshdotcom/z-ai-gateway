import { NextRequest, NextResponse } from 'next/server';
import { videoGenerations, extractClientIp } from '@/lib/zai-proxy';
import { authenticateApiKey, logUsage, incrementQuota } from '@/lib/api-auth';

// POST /api/v1/videos/generations - 视频生成（异步任务）
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error: authError, apiKey } = await authenticateApiKey(request);
  if (authError || !apiKey) return authError ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const body = await request.json();
    const { prompt, model, image_url, quality, with_audio, size, fps, duration, watermark_enabled } = body;

    // 参数验证
    if (!prompt && !image_url) {
      return NextResponse.json({
        error: {
          message: 'prompt 或 image_url 至少提供一个',
          type: 'invalid_request_error',
          hint: '请提供文本描述 (prompt) 或参考图片 (image_url) 来生成视频',
        },
      }, { status: 400 });
    }

    if (prompt && typeof prompt !== 'string') {
      return NextResponse.json({
        error: { message: 'prompt 必须是字符串', type: 'invalid_request_error' },
      }, { status: 400 });
    }

    if (prompt && prompt.length > 2000) {
      return NextResponse.json({
        error: { message: 'prompt 长度不能超过 2000 个字符', type: 'invalid_request_error' },
      }, { status: 400 });
    }

    const modelStr = model || 'cogvideox-2';

    // 调用视频生成 API
    const result = await videoGenerations({
      model: modelStr,
      prompt,
      image_url,
      quality: quality || 'speed',
      with_audio: with_audio ?? false,
      watermark_enabled: watermark_enabled ?? true,
      size,
      fps,
      duration,
    });

    // 从返回结果中提取任务 ID
    const resultData = result as unknown as Record<string, unknown>;
    const taskId = String(resultData.id || resultData.task_id || resultData.taskId || '');

    if (!taskId) {
      console.error('[VideoGeneration] 无法从返回结果中提取任务 ID:', JSON.stringify(resultData));
      return NextResponse.json({
        error: {
          message: '视频生成任务创建失败：无法获取任务ID',
          type: 'api_error',
        },
      }, { status: 500 });
    }

    // 估算 token 消耗
    const tokensIn = Math.ceil((prompt || '').length / 4);

    // 记录使用日志，包含 taskId 方便后续查询
    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/videos/generations',
      tokensIn,
      tokensOut: 0,
      model: modelStr,
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
      taskId,
      metadata: JSON.stringify({
        prompt: (prompt || '').slice(0, 200), // 只保存前200字符
        model: modelStr,
        quality: quality || 'speed',
        hasImage: !!image_url,
      }),
    });

    // 更新配额
    await incrementQuota(apiKey.id, 1);

    // 返回结构化的 OpenAI 兼容异步任务响应
    const pollUrl = `/api/v1/videos/results/${taskId}`;

    return NextResponse.json({
      data: {
        id: taskId,
        object: 'video.generation',
        created: Math.floor(Date.now() / 1000),
        status: 'processing',
        model: modelStr,
        prompt: prompt || '',
        poll_url: pollUrl,
        poll_interval: 3, // 建议轮询间隔（秒）
        result_url: pollUrl,
        // 保留原始返回供调试
        raw: result,
      },
    });
  } catch (error) {
    console.error('[VideoGeneration] 视频生成错误:', error);

    // 构建用户友好的错误消息
    let userMessage = '视频生成错误';
    let errorType = 'api_error';
    let statusCode = 500;

    const errMsg = error instanceof Error ? error.message : String(error);

    if (errMsg.includes('quota') || errMsg.includes('额度') || errMsg.includes('balance')) {
      userMessage = '上游服务额度不足，请联系管理员';
      errorType = 'insufficient_quota';
      statusCode = 503;
    } else if (errMsg.includes('model') || errMsg.includes('模型') || errMsg.includes('not found')) {
      userMessage = '请求的模型不存在或不可用，请检查模型名称';
      errorType = 'model_not_found';
      statusCode = 400;
    } else if (errMsg.includes('timeout') || errMsg.includes('超时')) {
      userMessage = '视频生成请求超时，请稍后重试';
      errorType = 'timeout';
      statusCode = 504;
    } else if (errMsg.includes('content') || errMsg.includes('内容') || errMsg.includes('审核') || errMsg.includes('safety')) {
      userMessage = '内容审核未通过，请修改提示词后重试';
      errorType = 'content_filtered';
      statusCode = 400;
    }

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/videos/generations',
      duration: Date.now() - startTime,
      status: 'error',
      error: errMsg,
      clientIp,
    });

    return NextResponse.json({
      error: {
        message: userMessage,
        type: errorType,
        detail: errMsg,
      },
    }, { status: statusCode });
  }
}
