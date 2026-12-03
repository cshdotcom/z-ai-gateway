import { NextRequest, NextResponse } from 'next/server';
import { functionsInvoke, getAvailableFunctions, extractClientIp } from '@/lib/zai-proxy';
import { authenticateApiKey, logUsage } from '@/lib/api-auth';

// GET /api/v1/functions/invoke - 获取可用函数/技能列表
export async function GET(request: NextRequest) {
  const { error: authError, apiKey } = await authenticateApiKey(request);
  if (authError || !apiKey) return authError ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const functions = await getAvailableFunctions();

    return NextResponse.json({
      object: 'list',
      data: functions.map(fn => ({
        id: fn.name,
        object: 'function',
        name: fn.name,
        description: fn.description,
        parameters: fn.parameters,
      })),
    });
  } catch (error) {
    console.error('Get functions error:', error);
    return NextResponse.json(
      { error: { message: error instanceof Error ? error.message : '获取函数列表失败' } },
      { status: 500 }
    );
  }
}

// POST /api/v1/functions/invoke - 调用 AI 技能函数
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error: authError, apiKey } = await authenticateApiKey(request);
  if (authError || !apiKey) return authError ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  try {
    const body = await request.json();
    const { function: functionName, name, arguments: functionArgs, args, input } = body;

    // 支持多种参数名: function/name 都行, arguments/args/input 都行
    const fnName = functionName || name;
    const fnArgs = functionArgs || args || input || {};

    if (!fnName) {
      return NextResponse.json(
        { error: { message: '必须提供 function 或 name 参数指定要调用的函数', type: 'invalid_request_error' } },
        { status: 400 }
      );
    }

    if (typeof fnArgs !== 'object' || fnArgs === null) {
      return NextResponse.json(
        { error: { message: 'arguments/args/input 必须是对象', type: 'invalid_request_error' } },
        { status: 400 }
      );
    }

    // 验证函数名是否在允许列表中
    const availableFunctions = await getAvailableFunctions();
    const allowedNames = availableFunctions.map(f => f.name);

    if (!allowedNames.includes(fnName)) {
      return NextResponse.json(
        {
          error: {
            message: `不支持的函数: ${fnName}`,
            type: 'invalid_request_error',
            available_functions: allowedNames,
          },
        },
        { status: 400 }
      );
    }

    // 验证必填参数
    const fnDef = availableFunctions.find(f => f.name === fnName);
    if (fnDef?.parameters?.required && Array.isArray(fnDef.parameters.required)) {
      const missingParams = fnDef.parameters.required.filter(
        (p: string) => !(p in fnArgs)
      );
      if (missingParams.length > 0) {
        return NextResponse.json(
          {
            error: {
              message: `函数 ${fnName} 缺少必填参数: ${missingParams.join(', ')}`,
              type: 'invalid_request_error',
              required_parameters: fnDef.parameters.required,
            },
          },
          { status: 400 }
        );
      }
    }

    // 调用函数
    const result = await functionsInvoke(fnName, fnArgs);

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: `/v1/functions/invoke`,
      tokensIn: Math.ceil(JSON.stringify(fnArgs).length / 4),
      tokensOut: 0,
      model: fnName,
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
      metadata: JSON.stringify({ function: fnName, args: JSON.stringify(fnArgs).slice(0, 500) }),
    });

    return NextResponse.json({
      object: 'function.result',
      function: fnName,
      data: result,
    });
  } catch (error) {
    console.error('Function invoke error:', error);

    const fnName = (await request.clone().json().catch(() => ({})))?.function || 'unknown';

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/functions/invoke',
      model: fnName,
      duration: Date.now() - startTime,
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      clientIp,
    });

    return NextResponse.json(
      { error: { message: error instanceof Error ? error.message : '函数调用失败', type: 'api_error' } },
      { status: 500 }
    );
  }
}
