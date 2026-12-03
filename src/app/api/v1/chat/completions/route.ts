import { NextRequest, NextResponse } from 'next/server';
import { chatCompletions, ragChatCompletions, webChatCompletions, extractClientIp } from '@/lib/zai-proxy';
import { authenticateApiKey, logUsage, incrementQuota } from '@/lib/api-auth';

function generateChatId() {
  return `chatcmpl-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function estimateTokens(messages: Array<Record<string, unknown>>): number {
  return messages.reduce((acc, m) => {
    const content = m.content;
    const text = typeof content === 'string' ? content : JSON.stringify(content);
    return acc + Math.ceil(text.length / 4);
  }, 0);
}

// POST /api/v1/chat/completions - OpenAI 兼容的聊天补全
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const clientIp = extractClientIp(request);
  const { error: authError, apiKey } = await authenticateApiKey(request);
  if (authError || !apiKey) return authError ?? NextResponse.json({ error: { message: '认证失败', type: 'authentication_error' } }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { message: '无效的请求体', type: 'invalid_request_error' } }, { status: 400 });
  }

  const messages = body.messages as Array<Record<string, unknown>> | undefined;
  const isStream = body.stream === true;
  const modelStr = (body.model as string) || 'gpt-4';
  const mode = body.mode as string; // 'rag' | 'web_chat' | undefined (normal)

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    // RAG/web_chat 模式下需要 query 参数
    if (mode !== 'rag' && mode !== 'web_chat') {
      return NextResponse.json({ error: { message: 'messages 不能为空', type: 'invalid_request_error' } }, { status: 400 });
    }
  }

  try {
    let response: unknown;

    // 处理不同的聊天模式
    if (mode === 'rag') {
      const query = body.query as string || (messages && messages.length > 0 ? typeof messages[messages.length - 1].content === 'string' ? messages[messages.length - 1].content as string : '' : '');
      if (!query) {
        return NextResponse.json({ error: { message: 'RAG 模式需要 query 参数或在最后一条消息中提供查询', type: 'invalid_request_error' } }, { status: 400 });
      }
      response = await ragChatCompletions({
        query,
        model: modelStr,
        messages: messages as Array<{ role: string; content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> }>,
        stream: isStream,
        temperature: body.temperature as number | undefined,
        max_tokens: body.max_tokens as number | undefined,
        top_p: body.top_p as number | undefined,
        frequency_penalty: body.frequency_penalty as number | undefined,
        presence_penalty: body.presence_penalty as number | undefined,
        searchNum: body.search_num as number | undefined,
        systemPrompt: body.system_prompt as string | undefined,
      }, apiKey.id);
    } else if (mode === 'web_chat') {
      const query = body.query as string || (messages && messages.length > 0 ? typeof messages[messages.length - 1].content === 'string' ? messages[messages.length - 1].content as string : '' : '');
      if (!query) {
        return NextResponse.json({ error: { message: '联网对话模式需要 query 参数或在最后一条消息中提供查询', type: 'invalid_request_error' } }, { status: 400 });
      }
      response = await webChatCompletions({
        query,
        model: modelStr,
        messages: messages as Array<{ role: string; content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> }>,
        stream: isStream,
        temperature: body.temperature as number | undefined,
        max_tokens: body.max_tokens as number | undefined,
        top_p: body.top_p as number | undefined,
        frequency_penalty: body.frequency_penalty as number | undefined,
        presence_penalty: body.presence_penalty as number | undefined,
        searchNum: body.search_num as number | undefined,
      }, apiKey.id);
    } else {
      // 普通聊天补全 - 安全策略由 chatCompletions 内部处理
      // 属于用户组的 API 密钥会自动应用策略，不属于用户组的（管理员自用）不受限制
      const zaiBody: Record<string, unknown> = {
        model: modelStr,
        messages,
        stream: isStream,
      };
      // 微调参数
      if (body.temperature !== undefined) zaiBody.temperature = body.temperature;
      if (body.max_tokens !== undefined) zaiBody.max_tokens = body.max_tokens;
      if (body.top_p !== undefined) zaiBody.top_p = body.top_p;
      if (body.frequency_penalty !== undefined) zaiBody.frequency_penalty = body.frequency_penalty;
      if (body.presence_penalty !== undefined) zaiBody.presence_penalty = body.presence_penalty;
      if (body.thinking !== undefined) zaiBody.thinking = body.thinking;

      response = await chatCompletions(zaiBody as Parameters<typeof chatCompletions>[0], apiKey.id);
    }

    // SDK 对流式返回 ReadableStream，非流式返回 Response 对象
    const isReadableStream = response instanceof ReadableStream || (response && typeof (response as ReadableStream).getReader === 'function');
    if (isStream && isReadableStream) {
      const chatId = generateChatId();
      const encoder = new TextEncoder();

      const readableStream = new ReadableStream({
        async start(controller) {
          let tokensOut = 0;
          try {
            const reader = (response as ReadableStream).getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';

              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed || !trimmed.startsWith('data:')) continue;

                const data = trimmed.slice(5).trim();
                if (data === '[DONE]') {
                  controller.enqueue(encoder.encode('data: [DONE]\n\n'));
                  continue;
                }

                try {
                  const parsed = JSON.parse(data);
                  const openaiChunk = {
                    id: chatId,
                    object: 'chat.completion.chunk',
                    created: Math.floor(Date.now() / 1000),
                    model: modelStr,
                    choices: parsed.choices || [{
                      index: 0,
                      delta: { content: parsed.content || '' },
                      finish_reason: null,
                    }],
                  };

                  if (parsed.choices?.[0]?.delta?.content) {
                    tokensOut += parsed.choices[0].delta.content.length;
                  }

                  controller.enqueue(encoder.encode(`data: ${JSON.stringify(openaiChunk)}\n\n`));
                } catch {
                  const openaiChunk = {
                    id: chatId,
                    object: 'chat.completion.chunk',
                    created: Math.floor(Date.now() / 1000),
                    model: modelStr,
                    choices: [{
                      index: 0,
                      delta: { content: data },
                      finish_reason: null,
                    }],
                  };
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify(openaiChunk)}\n\n`));
                }
              }
            }

            const inputTokens = estimateTokens(messages || []);
            const outputTokens = Math.ceil(tokensOut / 4);

            await logUsage({
              apiKeyId: apiKey.id,
              endpoint: '/v1/chat/completions',
              tokensIn: inputTokens,
              tokensOut: outputTokens,
              model: modelStr,
              duration: Date.now() - startTime,
              status: 'success',
              clientIp,
            });

            await incrementQuota(apiKey.id, outputTokens);
          } catch (streamError) {
            console.error('Stream error:', streamError);
            const errorChunk = {
              id: chatId,
              object: 'chat.completion.chunk',
              created: Math.floor(Date.now() / 1000),
              model: modelStr,
              choices: [{ index: 0, delta: {}, finish_reason: 'error' }],
            };
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(errorChunk)}\n\n`));
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          } finally {
            controller.close();
          }
        },
      });

      return new Response(readableStream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        },
      });
    }

    // 非流式响应
    const result = response as Record<string, unknown>;
    const chatId = generateChatId();
    const inputTokens = estimateTokens(messages || []);

    let outputTokens = 0;
    let responseContent = '';

    if (result.choices && Array.isArray(result.choices)) {
      const choice = result.choices[0] as Record<string, unknown>;
      if (choice.message && typeof choice.message === 'object') {
        const msg = choice.message as Record<string, unknown>;
        responseContent = (msg.content as string) || '';
      }
      outputTokens = Math.ceil(responseContent.length / 4);
    }

    const openaiResponse = {
      id: chatId,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: modelStr,
      choices: result.choices || [{
        index: 0,
        message: { role: 'assistant', content: responseContent || '' },
        finish_reason: 'stop',
      }],
      usage: {
        prompt_tokens: inputTokens,
        completion_tokens: outputTokens,
        total_tokens: inputTokens + outputTokens,
      },
    };

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/chat/completions',
      tokensIn: inputTokens,
      tokensOut: outputTokens,
      model: modelStr,
      duration: Date.now() - startTime,
      status: 'success',
      clientIp,
    });

    await incrementQuota(apiKey.id, outputTokens);

    return NextResponse.json(openaiResponse);
  } catch (error) {
    console.error('Chat completions error:', error);

    await logUsage({
      apiKeyId: apiKey.id,
      endpoint: '/v1/chat/completions',
      model: modelStr,
      duration: Date.now() - startTime,
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      clientIp,
    });

    return NextResponse.json({
      error: {
        message: error instanceof Error ? error.message : '内部服务器错误',
        type: 'api_error',
      },
    }, { status: 500 });
  }
}
