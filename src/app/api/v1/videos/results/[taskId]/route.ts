import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { authenticateApiKey, logUsage } from '@/lib/api-auth';
import { queryAsyncResult, extractClientIp } from '@/lib/zai-proxy';

// Z AI SDK 所有可能的状态映射到标准化状态
type StandardStatus = 'processing' | 'succeeded' | 'failed' | 'cancelled' | 'unknown';

function mapTaskStatus(rawStatus: unknown): StandardStatus {
  if (!rawStatus || typeof rawStatus !== 'string') return 'processing';

  const status = String(rawStatus).toLowerCase().trim();

  // 处理中的各种状态表示
  const processingStatuses = [
    'processing', 'pending', 'running', 'in_progress', 'inprogress',
    'queued', 'submitted', 'waiting', 'creating', 'generating',
    'not_started', 'started',
  ];
  // 成功的各种状态表示
  const succeededStatuses = [
    'succeeded', 'success', 'complete', 'completed', 'done',
    'finished', 'finished_success', 'ok', 'ready',
  ];
  // 失败的各种状态表示
  const failedStatuses = [
    'failed', 'error', 'failure', 'failed_error', 'aborted',
    'timed_out', 'timeout', 'internal_error', 'killed',
  ];
  // 取消的各种状态表示
  const cancelledStatuses = [
    'cancelled', 'canceled', 'revoked', 'stopped',
  ];

  if (processingStatuses.includes(status)) return 'processing';
  if (succeededStatuses.includes(status)) return 'succeeded';
  if (failedStatuses.includes(status)) return 'failed';
  if (cancelledStatuses.includes(status)) return 'cancelled';

  // 未知状态默认为 processing（保守处理）
  console.warn(`[VideoResult] 未知的任务状态: "${rawStatus}"，默认视为 processing`);
  return 'unknown';
}

// 提取视频 URL 的辅助函数
function extractVideoUrl(resultData: Record<string, unknown>): string | null {
  // 尝试多种可能的响应格式
  if (resultData.video_result) {
    const videoResult = resultData.video_result as Array<Record<string, unknown>>;
    if (videoResult && videoResult.length > 0) {
      return (videoResult[0].url as string) || (videoResult[0].video_url as string) || null;
    }
  }
  if (resultData.url) return resultData.url as string;
  if (resultData.video_url) return resultData.video_url as string;
  if (resultData.output) {
    const output = resultData.output as Record<string, unknown>;
    if (output.video_url) return output.video_url as string;
    if (output.url) return output.url as string;
    // output 可能是数组
    if (Array.isArray(output) && output.length > 0) {
      const first = output[0] as Record<string, unknown>;
      if (first.url) return first.url as string;
      if (first.video_url) return first.video_url as string;
    }
  }
  if (resultData.results) {
    const results = resultData.results as Array<Record<string, unknown>>;
    if (results && results.length > 0) {
      return (results[0].url as string) || (results[0].video_url as string) || null;
    }
  }
  if (resultData.data) {
    const data = resultData.data as Record<string, unknown>;
    if (data.url) return data.url as string;
    if (data.video_url) return data.video_url as string;
  }
  return null;
}

// 提取视频元数据
function extractVideoMetadata(resultData: Record<string, unknown>): Record<string, unknown> | null {
  const metadata: Record<string, unknown> = {};

  // 尝试从 video_result 提取
  if (resultData.video_result) {
    const videoResult = resultData.video_result as Array<Record<string, unknown>>;
    if (videoResult && videoResult.length > 0) {
      const first = videoResult[0];
      if (first.duration !== undefined) metadata.duration = first.duration;
      if (first.resolution !== undefined) metadata.resolution = first.resolution;
      if (first.width !== undefined) metadata.width = first.width;
      if (first.height !== undefined) metadata.height = first.height;
      if (first.fps !== undefined) metadata.fps = first.fps;
      if (first.size !== undefined) metadata.size = first.size;
      if (first.content_type !== undefined) metadata.content_type = first.content_type;
    }
  }

  // 尝试从 output 提取
  if (resultData.output) {
    const output = resultData.output as Record<string, unknown>;
    if (output.duration !== undefined && !metadata.duration) metadata.duration = output.duration;
    if (output.resolution !== undefined && !metadata.resolution) metadata.resolution = output.resolution;
    if (output.width !== undefined && !metadata.width) metadata.width = output.width;
    if (output.height !== undefined && !metadata.height) metadata.height = output.height;
    if (output.fps !== undefined && !metadata.fps) metadata.fps = output.fps;
  }

  // 尝试从顶层提取
  if (resultData.duration !== undefined && !metadata.duration) metadata.duration = resultData.duration;
  if (resultData.resolution !== undefined && !metadata.resolution) metadata.resolution = resultData.resolution;
  if (resultData.width !== undefined && !metadata.width) metadata.width = resultData.width;
  if (resultData.height !== undefined && !metadata.height) metadata.height = resultData.height;
  if (resultData.fps !== undefined && !metadata.fps) metadata.fps = resultData.fps;

  return Object.keys(metadata).length > 0 ? metadata : null;
}

// 提取用户友好的错误消息
function extractErrorMessage(resultData: Record<string, unknown>): string {
  if (resultData.error) {
    if (typeof resultData.error === 'string') return resultData.error;
    if (typeof resultData.error === 'object') {
      const err = resultData.error as Record<string, unknown>;
      return (err.message as string) || (err.msg as string) || (err.detail as string) || JSON.stringify(err);
    }
  }
  if (resultData.message && typeof resultData.message === 'string') return resultData.message;
  if (resultData.fail_reason && typeof resultData.fail_reason === 'string') return resultData.fail_reason;
  if (resultData.reason && typeof resultData.reason === 'string') return resultData.reason;
  return '视频生成失败，请稍后重试或联系管理员';
}

// 提取进度信息
function extractProgress(resultData: Record<string, unknown>): number | null {
  if (resultData.progress !== undefined) {
    const p = Number(resultData.progress);
    if (!isNaN(p)) return Math.min(100, Math.max(0, p));
  }
  if (resultData.percent !== undefined) {
    const p = Number(resultData.percent);
    if (!isNaN(p)) return Math.min(100, Math.max(0, p));
  }
  return null;
}

// GET /api/v1/videos/results/[taskId] - 查询视频生成结果
export async function GET(request: NextRequest, { params }: { params: Promise<{ taskId: string }> }) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error: authError, apiKey } = await authenticateApiKey(request);
  if (authError || !apiKey) return authError ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const { taskId } = await params;

    if (!taskId || taskId.trim() === '') {
      return NextResponse.json({
        error: { message: '任务ID不能为空', type: 'invalid_request_error' },
      }, { status: 400 });
    }

    const result = await queryAsyncResult(taskId);
    const resultData = result as Record<string, unknown>;

    // 映射到标准化状态
    const status = mapTaskStatus(resultData.status);

    // 构建响应的基础结构
    const pollUrl = `/api/v1/videos/results/${taskId}`;
    const responseBase: Record<string, unknown> = {
      id: taskId,
      object: 'video.generation.result',
      created: Math.floor(Date.now() / 1000),
      status,
      poll_url: pollUrl,
    };

    // 根据不同状态构建响应内容
    switch (status) {
      case 'processing':
      case 'unknown': {
        // 处理中状态
        const progress = extractProgress(resultData);
        if (progress !== null) responseBase.progress = progress;

        // 估算完成时间
        const estimatedTime = resultData.estimated_time ?? resultData.estimated_completion_time ?? null;
        if (estimatedTime !== null && estimatedTime !== undefined) {
          responseBase.estimated_time = Number(estimatedTime);
        }

        // 方便客户端的 result_url
        responseBase.result_url = pollUrl;

        // 构建响应，添加 Retry-After 头
        const response = NextResponse.json(responseBase);
        response.headers.set('Retry-After', '3');
        response.headers.set('X-Poll-Interval', '3');
        return response;
      }

      case 'succeeded': {
        // 成功状态
        const videoUrl = extractVideoUrl(resultData);
        const metadata = extractVideoMetadata(resultData);

        if (videoUrl) {
          const video: Record<string, unknown> = { url: videoUrl };
          if (metadata) video.metadata = metadata;
          responseBase.video = video;
        }

        responseBase.result_url = pollUrl;

        // 更新关联的 usage log 中的任务状态
        try {
          await db.usageLog.updateMany({
            where: { taskId, status: 'success' },
            data: { metadata: JSON.stringify({ videoStatus: 'succeeded', videoUrl }) },
          });
        } catch (logErr) {
          console.warn('[VideoResult] 更新 usage log 失败:', logErr);
        }

        return NextResponse.json(responseBase);
      }

      case 'failed': {
        // 失败状态
        const errorMsg = extractErrorMessage(resultData);
        responseBase.error = {
          message: errorMsg,
          type: 'generation_error',
        };

        // 更新关联的 usage log
        try {
          await db.usageLog.updateMany({
            where: { taskId },
            data: { status: 'error', error: errorMsg },
          });
        } catch (logErr) {
          console.warn('[VideoResult] 更新 usage log 失败:', logErr);
        }

        return NextResponse.json(responseBase, { status: 200 });
      }

      case 'cancelled': {
        // 取消状态
        responseBase.error = {
          message: '视频生成任务已被取消',
          type: 'generation_cancelled',
        };
        return NextResponse.json(responseBase, { status: 200 });
      }

      default: {
        // 理论上不会走到这里，但防御性编程
        responseBase.status = 'unknown';
        responseBase.error = {
          message: '无法确定任务状态，请稍后再试',
          type: 'unknown_status',
        };
        const fallbackResponse = NextResponse.json(responseBase);
        fallbackResponse.headers.set('Retry-After', '5');
        return fallbackResponse;
      }
    }
  } catch (error) {
    console.error('[VideoResult] 查询视频结果错误:', error);
    const errorMessage = error instanceof Error ? error.message : '查询结果错误';

    // 区分不同类型的错误给出用户友好的提示
    let userMessage = '查询视频结果时发生错误';
    let statusCode = 500;

    if (errorMessage.includes('not found') || errorMessage.includes('不存在') || errorMessage.includes('404')) {
      userMessage = '任务不存在或已过期，请检查任务ID是否正确';
      statusCode = 404;
    } else if (errorMessage.includes('timeout') || errorMessage.includes('超时')) {
      userMessage = '查询超时，请稍后重试';
      statusCode = 504;
    } else if (errorMessage.includes('unauthorized') || errorMessage.includes('未授权')) {
      userMessage = '无权访问该任务，请检查认证信息';
      statusCode = 403;
    }

    return NextResponse.json({
      error: {
        message: userMessage,
        type: 'query_error',
        detail: errorMessage,
      },
    }, { status: statusCode });
  } finally {
    // 记录查询日志
    try {
      await logUsage({
        apiKeyId: apiKey!.id,
        endpoint: '/v1/videos/results',
        duration: Date.now() - startTime,
        status: 'success',
        clientIp,
      });
    } catch {
      // 日志写入失败不影响主流程
    }
  }
}

// POST /api/v1/videos/results/[taskId] - 同时支持 POST 方式查询
export async function POST(request: NextRequest, { params }: { params: Promise<{ taskId: string }> }) {
  return GET(request, { params });
}
