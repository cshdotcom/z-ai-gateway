import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { extractClientIp } from '@/lib/zai-proxy';
import { authenticateApiKey, logUsage } from '@/lib/api-auth';

// GET /api/v1/videos/tasks - 查询视频生成任务列表
export async function GET(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error: authError, apiKey } = await authenticateApiKey(request);
  if (authError || !apiKey) return authError ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const { searchParams } = new URL(request.url);

    // 解析查询参数
    const statusFilter = searchParams.get('status'); // success | error | processing（过滤状态）
    const limitParam = searchParams.get('limit');
    const offsetParam = searchParams.get('offset');

    const limit = Math.min(Math.max(parseInt(limitParam || '20', 10) || 20, 1), 100); // 1~100，默认20
    const offset = Math.max(parseInt(offsetParam || '0', 10) || 0, 0);

    // 构建查询条件：查询该 API 密钥的视频生成记录
    const whereCondition: Record<string, unknown> = {
      apiKeyId: apiKey.id,
      endpoint: '/v1/videos/generations',
    };

    // 状态过滤
    if (statusFilter) {
      if (['success', 'error'].includes(statusFilter)) {
        whereCondition.status = statusFilter;
      } else if (statusFilter === 'processing') {
        whereCondition.status = 'success';
      }
    }

    // 查询总数
    const total = await db.usageLog.count({ where: whereCondition });

    // 查询记录列表
    const logs = await db.usageLog.findMany({
      where: whereCondition,
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
      select: {
        id: true,
        taskId: true,
        model: true,
        status: true,
        error: true,
        duration: true,
        metadata: true,
        createdAt: true,
      },
    });

    // 解析元数据并构建任务列表
    const tasks = logs.map((log) => {
      let metadata: Record<string, unknown> = {};
      try {
        if (log.metadata) {
          metadata = JSON.parse(log.metadata);
        }
      } catch {
        // 解析失败忽略
      }

      return {
        id: log.taskId || log.id,
        log_id: log.id,
        object: 'video.generation.task',
        status: log.status === 'success' ? 'processing' : log.status,
        model: log.model,
        created: Math.floor(log.createdAt.getTime() / 1000),
        created_at: log.createdAt.toISOString(),
        duration_ms: log.duration,
        ...(metadata.prompt ? { prompt: metadata.prompt } : {}),
        ...(metadata.quality ? { quality: metadata.quality } : {}),
        ...(metadata.hasImage !== undefined ? { has_image: metadata.hasImage } : {}),
        ...(log.error ? { error: log.error } : {}),
        result_url: log.taskId ? `/api/v1/videos/results/${log.taskId}` : null,
      };
    });

    // 检查哪些确实还在处理中
    const enrichedTasks = tasks.map((task) => {
      const originalLog = logs.find(l => l.taskId === task.id || l.id === task.log_id);
      if (originalLog?.metadata) {
        try {
          const meta = JSON.parse(originalLog.metadata) as Record<string, unknown>;
          if (meta.videoStatus === 'succeeded') {
            return { ...task, status: 'succeeded' };
          }
        } catch {
          // 忽略
        }
      }
      return task;
    });

    // 如果请求过滤了特定状态，应用过滤
    let filteredTasks = enrichedTasks;
    if (statusFilter === 'succeeded') {
      filteredTasks = enrichedTasks.filter(t => t.status === 'succeeded');
    } else if (statusFilter === 'failed') {
      filteredTasks = enrichedTasks.filter(t => t.status === 'error' || t.status === 'failed');
    } else if (statusFilter === 'processing') {
      filteredTasks = enrichedTasks.filter(t => t.status === 'processing');
    }

    // 记录查询日志
    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/videos/tasks',
      tokensIn: 0,
      tokensOut: 0,
      model: 'video-task-query',
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
    });

    return NextResponse.json({
      object: 'list',
      data: filteredTasks,
      total,
      limit,
      offset,
      has_more: offset + limit < total,
    });
  } catch (error) {
    console.error('[VideoTasks] 查询视频任务列表错误:', error);

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/videos/tasks',
      duration: Date.now() - startTime,
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      clientIp,
    });

    return NextResponse.json({
      error: {
        message: '查询视频任务列表失败',
        type: 'query_error',
        detail: error instanceof Error ? error.message : String(error),
      },
    }, { status: 500 });
  }
}

// POST /api/v1/videos/tasks - 支持 POST 方式查询视频任务列表
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error: authError, apiKey } = await authenticateApiKey(request);
  if (authError || !apiKey) return authError ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    let body: Record<string, unknown> = {};
    try {
      body = await request.json();
    } catch {
      // Empty body is OK
    }

    const statusFilter = (body.status || body.task_status) as string | undefined;
    const limit = Math.min(Math.max(Number(body.limit || body.page_size || 20), 1), 100);
    const offset = Math.max(Number(body.offset || ((Number(body.page || 1) - 1) * limit)), 0);

    // 构建查询条件
    const whereCondition: Record<string, unknown> = {
      apiKeyId: apiKey.id,
      endpoint: '/v1/videos/generations',
    };

    if (statusFilter) {
      if (['success', 'error'].includes(statusFilter)) {
        whereCondition.status = statusFilter;
      } else if (statusFilter === 'processing') {
        whereCondition.status = 'success';
      }
    }

    const total = await db.usageLog.count({ where: whereCondition });

    const logs = await db.usageLog.findMany({
      where: whereCondition,
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
      select: {
        id: true,
        taskId: true,
        model: true,
        status: true,
        error: true,
        duration: true,
        metadata: true,
        createdAt: true,
      },
    });

    const tasks = logs.map((log) => {
      let metadata: Record<string, unknown> = {};
      try {
        if (log.metadata) {
          metadata = JSON.parse(log.metadata);
        }
      } catch {
        // ignore
      }

      return {
        id: log.taskId || log.id,
        log_id: log.id,
        object: 'video.generation.task',
        status: log.status === 'success' ? 'processing' : log.status,
        model: log.model,
        created: Math.floor(log.createdAt.getTime() / 1000),
        created_at: log.createdAt.toISOString(),
        duration_ms: log.duration,
        ...(metadata.prompt ? { prompt: metadata.prompt } : {}),
        ...(metadata.quality ? { quality: metadata.quality } : {}),
        ...(metadata.hasImage !== undefined ? { has_image: metadata.hasImage } : {}),
        ...(log.error ? { error: log.error } : {}),
        result_url: log.taskId ? `/api/v1/videos/results/${log.taskId}` : null,
      };
    });

    // Check which are actually completed
    const enrichedTasks = tasks.map((task) => {
      const originalLog = logs.find(l => l.taskId === task.id || l.id === task.log_id);
      if (originalLog?.metadata) {
        try {
          const meta = JSON.parse(originalLog.metadata) as Record<string, unknown>;
          if (meta.videoStatus === 'succeeded') {
            return { ...task, status: 'succeeded' };
          }
        } catch {
          // ignore
        }
      }
      return task;
    });

    // Apply status filter
    let filteredTasks = enrichedTasks;
    if (statusFilter === 'succeeded') {
      filteredTasks = enrichedTasks.filter(t => t.status === 'succeeded');
    } else if (statusFilter === 'failed' || statusFilter === 'FAILED') {
      filteredTasks = enrichedTasks.filter(t => t.status === 'error' || t.status === 'failed');
    } else if (statusFilter === 'processing' || statusFilter === 'PROCESSING') {
      filteredTasks = enrichedTasks.filter(t => t.status === 'processing');
    }

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/videos/tasks',
      tokensIn: 0,
      tokensOut: 0,
      model: 'video-task-query',
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
    });

    return NextResponse.json({
      object: 'list',
      data: filteredTasks,
      total,
      limit,
      offset,
      has_more: offset + limit < total,
    });
  } catch (error) {
    console.error('[VideoTasks] POST 查询视频任务列表错误:', error);

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/videos/tasks',
      duration: Date.now() - startTime,
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      clientIp,
    });

    return NextResponse.json({
      error: {
        message: '查询视频任务列表失败',
        type: 'query_error',
        detail: error instanceof Error ? error.message : String(error),
      },
    }, { status: 500 });
  }
}
