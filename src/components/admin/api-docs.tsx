'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  BookOpen, ChevronDown, ChevronUp, Copy, Check,
  Shield, Zap, Brain, Wifi, Key, AlertTriangle,
  Code, FlaskConical, Lock, Eye, ListChecks,
} from 'lucide-react';

interface DocEndpoint {
  id: string;
  name: string;
  method: 'GET' | 'POST';
  path: string;
  description: string;
  params: Array<{ name: string; type: string; required: boolean; description: string }>;
  requestBody?: string;
  responseBody: string;
  notes?: string;
  pythonExample?: string;
  curlExtra?: string;
}

const ERROR_CODES = [
  { code: 400, desc: '请求参数错误', detail: '请求体格式错误、缺少必填参数或参数类型不正确' },
  { code: 401, desc: '认证失败', detail: 'API Key 无效、已过期或未提供 Authorization 头' },
  { code: 403, desc: '权限不足', detail: 'API Key 没有访问该资源的权限，或安全策略阻止了请求' },
  { code: 404, desc: '资源不存在', detail: '请求的模型、任务 ID 或接口路径不存在' },
  { code: 429, desc: '请求频率超限', detail: '超过 API Key 的频率限制（次/分钟），请降低请求频率' },
  { code: 500, desc: '服务器内部错误', detail: '网关内部错误，通常为上游服务异常，请稍后重试' },
  { code: 502, desc: '网关错误', detail: '上游服务不可用或返回了无效响应' },
  { code: 503, desc: '服务暂不可用', detail: '上游服务正在维护或过载，请稍后重试' },
];

const ENDPOINTS: DocEndpoint[] = [
  {
    id: 'chat-completions',
    name: 'Chat Completions',
    method: 'POST',
    path: '/v1/chat/completions',
    description: '创建聊天补全，支持流式和非流式响应。完全兼容 OpenAI Chat Completions API 格式，支持 Vision 多模态输入、RAG 模式和 Web+Chat 实时搜索模式。通过 mode 参数切换不同的对话模式。',
    params: [
      { name: 'model', type: 'string', required: true, description: '模型 ID，如 gpt-4o-mini、gpt-4o 等' },
      { name: 'messages', type: 'array', required: true, description: '消息数组，每条包含 role 和 content' },
      { name: 'stream', type: 'boolean', required: false, description: '是否使用流式响应，默认 false' },
      { name: 'mode', type: 'string', required: false, description: '对话模式：normal（默认）| rag | web_chat' },
      { name: 'query', type: 'string', required: false, description: 'RAG/Web+Chat 模式的搜索关键词（未指定则从 messages 提取）' },
      { name: 'search_num', type: 'number', required: false, description: 'RAG/Web+Chat 模式搜索结果数，默认 5' },
      { name: 'temperature', type: 'number', required: false, description: '生成温度 0-2，默认 0.7。越高越随机' },
      { name: 'top_p', type: 'number', required: false, description: '核采样概率 0-1，默认 1。与 temperature 二选一' },
      { name: 'max_tokens', type: 'number', required: false, description: '最大生成 token 数' },
      { name: 'frequency_penalty', type: 'number', required: false, description: '频率惩罚 -2 到 2，降低重复词频率' },
      { name: 'presence_penalty', type: 'number', required: false, description: '存在惩罚 -2 到 2，增加话题多样性' },
      { name: 'thinking', type: 'object', required: false, description: '思考模式配置，如 { type: "enabled", budget_tokens: 10000 }' },
    ],
    requestBody: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a helpful assistant.' },
        { role: 'user', content: 'Hello!' },
      ],
      stream: false,
      temperature: 0.7,
      max_tokens: 2048,
    }, null, 2),
    responseBody: JSON.stringify({
      id: 'chatcmpl-xxx',
      object: 'chat.completion',
      created: 1234567890,
      model: 'gpt-4o-mini',
      choices: [{
        index: 0,
        message: { role: 'assistant', content: 'Hello! How can I help you?' },
        finish_reason: 'stop',
      }],
      usage: { prompt_tokens: 10, completion_tokens: 8, total_tokens: 18 },
    }, null, 2),
    pythonExample: `import openai

client = openai.OpenAI(
    api_key="sk-YOUR-API-KEY",
    base_url="${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1"
)

response = client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "Hello!"},
    ],
    stream=False,
    temperature=0.7,
    max_tokens=2048,
)

print(response.choices[0].message.content)`,
    notes: '当 stream: true 时，返回 Server-Sent Events (SSE) 格式，每个 chunk 为 chat.completion.chunk 对象。messages 中如果包含 image_url 或 video_url 类型的内容，自动切换到 Vision 模式。设置 mode 参数可启用 RAG 或 Web+Chat 模式。',
  },
  {
    id: 'models',
    name: 'Models',
    method: 'GET',
    path: '/v1/models',
    description: '获取可用模型列表，返回 OpenAI 兼容格式。认证后可获取模型扩展信息（类型、能力、最大 token 数）。',
    params: [],
    responseBody: JSON.stringify({
      object: 'list',
      data: [{
        id: 'gpt-4o-mini',
        object: 'model',
        created: 1234567890,
        owned_by: 'zai-gateway',
      }],
    }, null, 2),
    pythonExample: `import openai

client = openai.OpenAI(
    api_key="sk-YOUR-API-KEY",
    base_url="${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1"
)

models = client.models.list()
for model in models.data:
    print(model.id)`,
    notes: '携带 API Key 请求会返回额外的 type、capabilities、max_tokens 字段。',
  },
  {
    id: 'model-check',
    name: 'Model Check',
    method: 'POST',
    path: '/v1/models',
    description: '检测指定模型是否可用，对聊天模型会发送最小测试请求并返回延迟信息。',
    params: [
      { name: 'model', type: 'string', required: true, description: '要检测的模型 ID' },
      { name: 'test_prompt', type: 'string', required: false, description: '自定义测试提示词，默认为 "Hi"' },
    ],
    requestBody: JSON.stringify({ model: 'gpt-4o-mini' }, null, 2),
    responseBody: JSON.stringify({
      model: 'gpt-4o-mini',
      available: true,
      type: 'chat',
      capabilities: ['chat', 'vision'],
      max_tokens: 128000,
      latency_ms: 1234,
      test_result: 'ok',
    }, null, 2),
    pythonExample: `import requests

response = requests.post(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/models",
    headers={
        "Authorization": "Bearer sk-YOUR-API-KEY",
        "Content-Type": "application/json",
    },
    json={"model": "gpt-4o-mini"},
)
print(response.json())`,
  },
  {
    id: 'image-gen',
    name: 'Image Generations',
    method: 'POST',
    path: '/v1/images/generations',
    description: '根据文本提示生成图片，兼容 OpenAI Images API 格式。支持多种尺寸输出。',
    params: [
      { name: 'prompt', type: 'string', required: true, description: '图片描述' },
      { name: 'model', type: 'string', required: false, description: '模型，默认 dall-e-3' },
      { name: 'size', type: 'string', required: false, description: '尺寸：1024x1024 | 768x1344 | 1344x768 等' },
      { name: 'n', type: 'number', required: false, description: '生成图片数量，默认 1' },
      { name: 'response_format', type: 'string', required: false, description: '响应格式：url | b64_json，默认 url' },
    ],
    requestBody: JSON.stringify({
      model: 'dall-e-3',
      prompt: 'A cute cat in a garden',
      size: '1024x1024',
    }, null, 2),
    responseBody: JSON.stringify({
      created: 1234567890,
      data: [{ b64_json: '...', url: 'https://...' }],
    }, null, 2),
    pythonExample: `import openai

client = openai.OpenAI(
    api_key="sk-YOUR-API-KEY",
    base_url="${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1"
)

response = client.images.generate(
    model="dall-e-3",
    prompt="A cute cat in a garden",
    size="1024x1024",
)
print(response.data[0].url)`,
  },
  {
    id: 'image-edit',
    name: 'Image Edits',
    method: 'POST',
    path: '/v1/images/edits',
    description: '编辑已有图片，需提供源图片（URL 或 base64）和编辑提示词。',
    params: [
      { name: 'prompt', type: 'string', required: true, description: '编辑描述' },
      { name: 'image', type: 'string', required: true, description: '源图片 URL 或 base64' },
      { name: 'model', type: 'string', required: false, description: '模型，默认 dall-e-3' },
      { name: 'size', type: 'string', required: false, description: '尺寸' },
    ],
    requestBody: JSON.stringify({
      model: 'dall-e-3',
      prompt: 'Change the background to a beach',
      image: 'https://example.com/photo.jpg',
    }, null, 2),
    responseBody: JSON.stringify({
      created: 1234567890,
      data: [{ b64_json: '...' }],
    }, null, 2),
    pythonExample: `import requests

response = requests.post(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/images/edits",
    headers={
        "Authorization": "Bearer sk-YOUR-API-KEY",
        "Content-Type": "application/json",
    },
    json={
        "model": "dall-e-3",
        "prompt": "Change the background to a beach",
        "image": "https://example.com/photo.jpg",
    },
)
print(response.json())`,
  },
  {
    id: 'tts',
    name: 'Text-to-Speech',
    method: 'POST',
    path: '/v1/audio/speech',
    description: '将文本转换为语音，兼容 OpenAI Audio Speech API。返回音频二进制数据。',
    params: [
      { name: 'input', type: 'string', required: true, description: '要转换的文本' },
      { name: 'voice', type: 'string', required: false, description: '语音类型，默认 alloy' },
      { name: 'model', type: 'string', required: false, description: '模型，默认 tts-1' },
      { name: 'response_format', type: 'string', required: false, description: '音频格式：wav | mp3 等' },
      { name: 'speed', type: 'number', required: false, description: '语速，默认 1' },
    ],
    requestBody: JSON.stringify({
      model: 'tts-1',
      input: 'Hello, this is a text-to-speech test.',
      voice: 'alloy',
    }, null, 2),
    responseBody: '返回音频二进制数据 (Content-Type: audio/wav)',
    pythonExample: `import openai

client = openai.OpenAI(
    api_key="sk-YOUR-API-KEY",
    base_url="${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1"
)

response = client.audio.speech.create(
    model="tts-1",
    voice="alloy",
    input="Hello, this is a text-to-speech test.",
)

# Save to file
with open("output.mp3", "wb") as f:
    f.write(response.content)`,
  },
  {
    id: 'asr',
    name: 'Speech-to-Text',
    method: 'POST',
    path: '/v1/audio/transcriptions',
    description: '将音频转换为文本，兼容 OpenAI Audio Transcriptions API。需要 FormData 上传音频文件。',
    params: [
      { name: 'file', type: 'File', required: true, description: '音频文件 (FormData)' },
      { name: 'model', type: 'string', required: false, description: '模型，默认 whisper-1' },
    ],
    requestBody: 'FormData: file=<audio_file>&model=whisper-1',
    responseBody: JSON.stringify({ text: '识别的文本内容' }, null, 2),
    pythonExample: `import openai

client = openai.OpenAI(
    api_key="sk-YOUR-API-KEY",
    base_url="${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1"
)

with open("audio.mp3", "rb") as audio_file:
    transcript = client.audio.transcriptions.create(
        model="whisper-1",
        file=audio_file,
    )

print(transcript.text)`,
    notes: '此接口使用 multipart/form-data 格式，需要上传音频文件。',
  },
  {
    id: 'video-gen',
    name: 'Video Generations',
    method: 'POST',
    path: '/v1/videos/generations',
    description: '生成视频（异步任务），返回任务 ID 用于后续查询结果。支持文本生成视频和图片转视频。',
    params: [
      { name: 'prompt', type: 'string', required: false, description: '视频描述（prompt 和 image_url 至少提供一个）' },
      { name: 'image_url', type: 'string | string[]', required: false, description: '参考图片 URL' },
      { name: 'quality', type: 'string', required: false, description: '质量：speed | quality' },
      { name: 'with_audio', type: 'boolean', required: false, description: '是否包含音频' },
      { name: 'duration', type: 'number', required: false, description: '视频时长（秒）' },
      { name: 'model', type: 'string', required: false, description: '视频生成模型，默认 cogvideox-2' },
    ],
    requestBody: JSON.stringify({
      model: 'cogvideox-2',
      prompt: 'A cat basking in the sun on a balcony',
      quality: 'speed',
    }, null, 2),
    responseBody: JSON.stringify({
      id: 'task-xxx',
      task_status: 'PROCESSING',
      model: 'cogvideox-2',
    }, null, 2),
    pythonExample: `import requests

response = requests.post(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/videos/generations",
    headers={
        "Authorization": "Bearer sk-YOUR-API-KEY",
        "Content-Type": "application/json",
    },
    json={
        "model": "cogvideox-2",
        "prompt": "A cat basking in the sun on a balcony",
        "quality": "speed",
    },
)
task = response.json()
task_id = task["id"]
print(f"Task ID: {task_id}")`,
    notes: '视频生成是异步任务，使用 GET /v1/videos/results/{taskId} 查询结果，也可使用 POST /v1/videos/tasks 列出所有视频任务。',
  },
  {
    id: 'video-result',
    name: 'Video Result Query',
    method: 'GET',
    path: '/v1/videos/results/{taskId}',
    description: '查询视频生成任务结果。任务状态：PROCESSING → SUCCESS / FAILED。',
    params: [
      { name: 'taskId', type: 'string', required: true, description: '任务 ID（路径参数）' },
    ],
    responseBody: JSON.stringify({
      id: 'task-xxx',
      task_status: 'SUCCESS',
      video_result: [{ url: 'https://video-url.mp4' }],
    }, null, 2),
    pythonExample: `import requests
import time

task_id = "task-xxx"
headers = {"Authorization": "Bearer sk-YOUR-API-KEY"}

# Poll for result
while True:
    resp = requests.get(
        "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/videos/results/" + task_id,
        headers=headers,
    )
    data = resp.json()
    status = data.get("task_status", data.get("status", ""))
    if status in ("SUCCESS", "FAILED", "SUCCEEDED", "COMPLETED"):
        print(f"Status: {status}")
        if "video_result" in data:
            print(f"Video URL: {data['video_result'][0]['url']}")
        break
    time.sleep(3)`,
  },
  {
    id: 'video-tasks',
    name: 'Video Tasks List',
    method: 'POST',
    path: '/v1/videos/tasks',
    description: '列出视频生成任务。返回当前 API Key 下的所有视频任务列表，包含任务状态、创建时间等信息。',
    params: [
      { name: 'page', type: 'number', required: false, description: '页码，默认 1' },
      { name: 'page_size', type: 'number', required: false, description: '每页数量，默认 20' },
      { name: 'status', type: 'string', required: false, description: '按状态筛选：PROCESSING | SUCCESS | FAILED' },
    ],
    requestBody: JSON.stringify({
      page: 1,
      page_size: 10,
    }, null, 2),
    responseBody: JSON.stringify({
      total: 25,
      page: 1,
      page_size: 10,
      tasks: [{
        id: 'task-xxx',
        task_status: 'SUCCESS',
        model: 'cogvideox-2',
        created_at: '2024-01-01T00:00:00Z',
        video_result: [{ url: 'https://video-url.mp4' }],
      }],
    }, null, 2),
    pythonExample: `import requests

response = requests.post(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/videos/tasks",
    headers={
        "Authorization": "Bearer sk-YOUR-API-KEY",
        "Content-Type": "application/json",
    },
    json={"page": 1, "page_size": 10},
)
data = response.json()
for task in data["tasks"]:
    print(f"{task['id']}: {task['task_status']}")`,
    notes: '此接口返回当前 API Key 下的所有视频任务，可用于批量查询任务状态和结果。',
  },
  {
    id: 'search-post',
    name: 'Web Search (POST)',
    method: 'POST',
    path: '/v1/search',
    description: '网络搜索，返回 Bing Search API 兼容格式。支持 JSON 请求体，可通过参数控制搜索范围和结果数量。',
    params: [
      { name: 'query', type: 'string', required: true, description: '搜索关键词（也可用 q）' },
      { name: 'num', type: 'number', required: false, description: '结果数量，默认 10' },
      { name: 'count', type: 'number', required: false, description: '同 num，兼容 Bing 参数' },
      { name: 'freshness', type: 'string', required: false, description: '时间范围：day | week | month' },
      { name: 'recency_days', type: 'number', required: false, description: '最近 N 天' },
      { name: 'mkt', type: 'string', required: false, description: '市场/语言，默认 zh-cn' },
      { name: 'offset', type: 'number', required: false, description: '结果偏移量' },
    ],
    requestBody: JSON.stringify({
      query: 'artificial intelligence',
      num: 5,
      freshness: 'week',
    }, null, 2),
    responseBody: JSON.stringify({
      _type: 'SearchResponse',
      queryContext: { originalQuery: 'artificial intelligence' },
      webPages: {
        totalEstimatedMatches: 5,
        value: [{
          id: '0',
          name: 'AI News',
          url: 'https://example.com',
          snippet: 'Latest AI developments...',
          datePublished: '2024-01-01',
        }],
      },
    }, null, 2),
    pythonExample: `import requests

response = requests.post(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/search",
    headers={
        "Authorization": "Bearer sk-YOUR-API-KEY",
        "Content-Type": "application/json",
    },
    json={
        "query": "artificial intelligence",
        "num": 5,
        "freshness": "week",
    },
)
results = response.json()
for page in results.get("webPages", {}).get("value", []):
    print(f"{page['name']}: {page['url']}")`,
    notes: '返回格式完全兼容 Bing Search API v7，可直接替换 Bing API 使用。也支持 GET 方式调用。',
  },
  {
    id: 'search-get',
    name: 'Web Search (GET)',
    method: 'GET',
    path: '/v1/search?q=keyword&count=10',
    description: '网络搜索 GET 方式，使用 OData 查询参数，完全兼容 Bing Search API 调用方式。',
    params: [
      { name: 'q', type: 'string', required: true, description: '搜索关键词（OData 参数名）' },
      { name: 'count', type: 'number', required: false, description: '结果数量' },
      { name: 'offset', type: 'number', required: false, description: '结果偏移量' },
      { name: 'mkt', type: 'string', required: false, description: '市场/语言' },
      { name: 'freshness', type: 'string', required: false, description: '时间范围：day | week | month' },
      { name: 'safeSearch', type: 'string', required: false, description: '安全搜索：Off | Moderate | Strict' },
    ],
    responseBody: '同 POST /v1/search 的响应格式',
    pythonExample: `import requests

response = requests.get(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/search",
    headers={"Authorization": "Bearer sk-YOUR-API-KEY"},
    params={"q": "artificial intelligence", "count": 5},
)
print(response.json())`,
    notes: '这是 Bing Search API 的标准调用方式。只需将原 Bing API 的 base URL 替换为本网关地址即可。',
  },
  {
    id: 'page-reader-post',
    name: 'Page Reader (POST)',
    method: 'POST',
    path: '/v1/page-reader',
    description: '提取网页内容，返回页面标题、HTML 内容、发布时间等结构化数据。适合内容提取和摘要生成。',
    params: [
      { name: 'url', type: 'string', required: true, description: '要读取的网页 URL' },
    ],
    requestBody: JSON.stringify({ url: 'https://example.com' }, null, 2),
    responseBody: JSON.stringify({
      _type: 'PageReaderResponse',
      url: 'https://example.com',
      title: 'Example Page',
      content: '<html>...</html>',
      publishedTime: '2024-01-01',
      usage: { tokens: 500 },
    }, null, 2),
    pythonExample: `import requests

response = requests.post(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/page-reader",
    headers={
        "Authorization": "Bearer sk-YOUR-API-KEY",
        "Content-Type": "application/json",
    },
    json={"url": "https://example.com"},
)
data = response.json()
print(f"Title: {data['title']}")
print(f"Content length: {len(data['content'])} chars")`,
  },
  {
    id: 'page-reader-get',
    name: 'Page Reader (GET)',
    method: 'GET',
    path: '/v1/page-reader?url=https://example.com',
    description: '提取网页内容的 GET 方式，便于浏览器直接调用。',
    params: [
      { name: 'url', type: 'string', required: true, description: '要读取的网页 URL' },
    ],
    responseBody: '同 POST /v1/page-reader 的响应格式',
    pythonExample: `import requests

response = requests.get(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/page-reader",
    headers={"Authorization": "Bearer sk-YOUR-API-KEY"},
    params={"url": "https://example.com"},
)
print(response.json())`,
  },
  {
    id: 'functions-list',
    name: 'Functions List',
    method: 'GET',
    path: '/v1/functions/invoke',
    description: '获取可用的 AI 技能函数列表。目前支持 web_search（网络搜索）和 page_reader（网页内容提取）等技能。这些函数可以在聊天补全中通过 RAG/Web+Chat 模式自动调用，也可以通过此接口独立调用。',
    params: [],
    responseBody: JSON.stringify({
      object: 'list',
      data: [{
        id: 'web_search',
        object: 'function',
        name: 'web_search',
        description: '网络搜索 - 搜索互联网获取最新信息，返回搜索结果列表',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: '搜索关键词' },
            num: { type: 'number', description: '返回结果数量，默认10' },
          },
          required: ['query'],
        },
      }],
    }, null, 2),
    pythonExample: `import requests

response = requests.get(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/functions/invoke",
    headers={"Authorization": "Bearer sk-YOUR-API-KEY"},
)
for fn in response.json()["data"]:
    print(f"{fn['name']}: {fn['description']}")`,
    notes: '此接口返回当前系统支持的所有 AI 技能函数，包括函数名、描述和参数定义。',
  },
  {
    id: 'functions-invoke',
    name: 'Function Invoke',
    method: 'POST',
    path: '/v1/functions/invoke',
    description: '调用 AI 技能函数。支持 web_search（网络搜索）和 page_reader（网页内容提取）等技能。通过 function 参数指定函数名，arguments 参数传递函数参数。',
    params: [
      { name: 'function', type: 'string', required: true, description: '要调用的函数名：web_search | page_reader（也可使用 name 参数）' },
      { name: 'arguments', type: 'object', required: true, description: '函数参数对象（也可使用 args 或 input 参数）' },
    ],
    requestBody: JSON.stringify({
      function: 'web_search',
      arguments: {
        query: '人工智能最新进展',
        num: 5,
      },
    }, null, 2),
    responseBody: JSON.stringify({
      object: 'function.result',
      function: 'web_search',
      data: [{
        name: 'AI News',
        url: 'https://example.com',
        snippet: 'Latest AI developments...',
        host_name: 'example.com',
      }],
    }, null, 2),
    pythonExample: `import requests

# Web Search
response = requests.post(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/functions/invoke",
    headers={
        "Authorization": "Bearer sk-YOUR-API-KEY",
        "Content-Type": "application/json",
    },
    json={
        "function": "web_search",
        "arguments": {"query": "AI latest news", "num": 5},
    },
)
results = response.json()
for item in results["data"]:
    print(f"{item['name']}: {item['url']}")

# Page Reader
response = requests.post(
    "${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/functions/invoke",
    headers={
        "Authorization": "Bearer sk-YOUR-API-KEY",
        "Content-Type": "application/json",
    },
    json={
        "function": "page_reader",
        "arguments": {"url": "https://example.com"},
    },
)
page = response.json()
print(page["data"]["title"])`,
    notes: '这是统一的函数调用接口，可以调用任何已注册的 AI 技能函数。参数名支持 function/name 和 arguments/args/input 两种写法。',
  },
];

// ─── JSON Syntax Highlighter ───────────────────────────────────────────────

function isJsonLike(text: string): boolean {
  if (text.startsWith('返回') || text.startsWith('FormData') || text.startsWith('同')) return false;
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function highlightJson(text: string): string {
  return text
    .replace(
      /("(?:[^"\\]|\\.)*")\s*:/g,
      '<span class="text-emerald-400">$1</span>:'
    )
    .replace(
      /:\s*("(?:[^"\\]|\\.)*")/g,
      ': <span class="text-amber-300">$1</span>'
    )
    .replace(
      /:\s*(\d+\.?\d*)/g,
      ': <span class="text-blue-300">$1</span>'
    )
    .replace(
      /:\s*(true|false)/g,
      ': <span class="text-purple-400">$1</span>'
    )
    .replace(
      /:\s*(null)/g,
      ': <span class="text-red-400">$1</span>'
    );
}

function JsonHighlight({ text }: { text: string }) {
  if (!isJsonLike(text)) {
    return <span className="text-slate-300">{text}</span>;
  }
  const highlighted = highlightJson(text);
  return <span dangerouslySetInnerHTML={{ __html: highlighted }} />;
}

// ─── Component ─────────────────────────────────────────────────────────────

export default function ApiDocs() {
  const [expandedId, setExpandedId] = useState<string | null>('chat-completions');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [codeTab, setCodeTab] = useState<Record<string, 'curl' | 'python'>>({});

  const getCodeTab = (id: string) => codeTab[id] || 'curl';

  const copyCode = async (code: string, id: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const generateCurl = (ep: DocEndpoint) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    if (ep.method === 'GET') {
      return `curl "${origin}${ep.path}" \\
  -H "Authorization: Bearer sk-YOUR-API-KEY"`;
    }
    return `curl -X POST "${origin}${ep.path}" \\
  -H "Authorization: Bearer sk-YOUR-API-KEY" \\
  -H "Content-Type: application/json" \\
  -d '${ep.requestBody?.replace(/\n/g, ' ').replace(/\s+/g, ' ') || ''}'`;
  };

  const handleTryIt = (ep: DocEndpoint) => {
    // Store pre-fill data in localStorage for the API tester to read
    const testerData = {
      endpointId: ep.id,
      path: ep.method === 'GET' ? ep.path : ep.path,
      method: ep.method,
      requestBody: ep.requestBody || '',
    };
    localStorage.setItem('api_tester_prefill', JSON.stringify(testerData));
    // Dispatch custom event to navigate to tester
    window.dispatchEvent(new CustomEvent('navigate-to-tester'));
  };

  const groupOrder = ['chat', 'image', 'audio', 'video', 'search', 'functions'];
  const grouped = ENDPOINTS.reduce<Record<string, DocEndpoint[]>>((acc, ep) => {
    let group = 'other';
    if (ep.path.includes('/chat/')) group = 'chat';
    else if (ep.path.includes('/images/')) group = 'image';
    else if (ep.path.includes('/audio/')) group = 'audio';
    else if (ep.path.includes('/video')) group = 'video';
    else if (ep.path.includes('/search') || ep.path.includes('/page-reader')) group = 'search';
    else if (ep.path.includes('/functions')) group = 'functions';
    else if (ep.path.includes('/models')) group = 'chat';

    if (!acc[group]) acc[group] = [];
    acc[group].push(ep);
    return acc;
  }, {});

  const groupLabels: Record<string, string> = {
    chat: '聊天 & 模型',
    image: '图片',
    audio: '音频',
    video: '视频',
    search: '搜索 & 读取',
    functions: 'AI 技能函数',
    other: '其他',
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-white">API 文档</h2>
        <p className="text-slate-400 mt-1 text-sm">OpenAI 兼容 API 接口文档，所有接口均支持 Bearer Token 认证</p>
      </div>

      {/* ─── 认证说明 Section ─────────────────────────────────────────────── */}
      <Card className="bg-slate-800/50 border-emerald-500/20 border">
        <CardContent className="p-3 md:p-6">
          <div className="flex items-center gap-2 mb-3">
            <Key className="w-4 h-4 text-emerald-400" />
            <h3 className="text-white font-medium text-sm md:text-base">认证说明</h3>
          </div>
          <div className="space-y-3 text-sm">
            <p className="text-slate-300">
              所有 API 接口均使用 <code className="text-emerald-400 bg-slate-700/50 px-1.5 py-0.5 rounded text-xs">Bearer Token</code> 认证方式。
              在请求头中添加 <code className="text-emerald-400 bg-slate-700/50 px-1.5 py-0.5 rounded text-xs">Authorization: Bearer sk-xxx</code> 即可。
            </p>
            <div className="bg-slate-900/50 border border-slate-700 rounded-lg p-3">
              <p className="text-slate-500 text-xs mb-1">请求头示例</p>
              <code className="text-emerald-400 text-xs font-mono">Authorization: Bearer sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx</code>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-slate-700/20 rounded-lg p-2.5">
                <div className="flex items-center gap-1.5 mb-1">
                  <Lock className="w-3 h-3 text-emerald-400" />
                  <span className="text-slate-400 text-xs font-medium">密钥安全</span>
                </div>
                <p className="text-slate-500 text-xs">API Key 仅在创建时显示一次，请妥善保管</p>
              </div>
              <div className="bg-slate-700/20 rounded-lg p-2.5">
                <div className="flex items-center gap-1.5 mb-1">
                  <Eye className="w-3 h-3 text-blue-400" />
                  <span className="text-slate-400 text-xs font-medium">权限控制</span>
                </div>
                <p className="text-slate-500 text-xs">密钥关联用户组，自动应用安全策略</p>
              </div>
              <div className="bg-slate-700/20 rounded-lg p-2.5">
                <div className="flex items-center gap-1.5 mb-1">
                  <Zap className="w-3 h-3 text-amber-400" />
                  <span className="text-slate-400 text-xs font-medium">兼容模式</span>
                </div>
                <p className="text-slate-500 text-xs">开启后使用系统 SDK 配置，无需额外设置</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ─── 模式说明 Section ─────────────────────────────────────────────── */}
      <Card className="bg-slate-800/50 border-blue-500/20 border">
        <CardContent className="p-3 md:p-6">
          <div className="flex items-center gap-2 mb-3">
            <Brain className="w-4 h-4 text-blue-400" />
            <h3 className="text-white font-medium text-sm md:text-base">模式说明</h3>
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Normal Mode */}
              <div className="bg-slate-700/20 rounded-lg p-3 border border-slate-600/30">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                    <Zap className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-white text-sm font-medium">普通模式</p>
                    <code className="text-emerald-400 text-xs">mode: "normal"</code>
                  </div>
                </div>
                <p className="text-slate-400 text-xs">标准对话模式，直接与模型交互。无需设置 mode 参数，此为默认模式。支持流式/非流式、Vision 多模态等。</p>
              </div>
              {/* RAG Mode */}
              <div className="bg-slate-700/20 rounded-lg p-3 border border-slate-600/30">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                    <Brain className="w-3.5 h-3.5 text-blue-400" />
                  </div>
                  <div>
                    <p className="text-white text-sm font-medium">RAG 模式</p>
                    <code className="text-blue-400 text-xs">mode: "rag"</code>
                  </div>
                </div>
                <p className="text-slate-400 text-xs">先进行网络搜索，将搜索结果作为上下文注入对话。通过 query 参数指定搜索关键词，search_num 控制结果数量。适合知识密集型问答。</p>
              </div>
              {/* Web+Chat Mode */}
              <div className="bg-slate-700/20 rounded-lg p-3 border border-slate-600/30">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
                    <Wifi className="w-3.5 h-3.5 text-purple-400" />
                  </div>
                  <div>
                    <p className="text-white text-sm font-medium">Web+Chat 模式</p>
                    <code className="text-purple-400 text-xs">mode: "web_chat"</code>
                  </div>
                </div>
                <p className="text-slate-400 text-xs">实时搜索对话模式，模型在生成回复时会参考最新的网络搜索结果。适合需要实时信息的场景，如新闻、天气、股价等。</p>
              </div>
            </div>
            <div className="bg-slate-900/50 border border-slate-700 rounded-lg p-3">
              <p className="text-slate-500 text-xs mb-1">RAG / Web+Chat 模式请求示例</p>
              <pre className="text-xs text-slate-300 font-mono whitespace-pre-wrap">{`{
  "model": "gpt-4o-mini",
  "messages": [{ "role": "user", "content": "最新的AI新闻" }],
  "mode": "rag",
  "query": "AI 最新进展 2024",
  "search_num": 5,
  "stream": false
}`}</pre>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ─── 安全策略 Section ─────────────────────────────────────────────── */}
      <Card className="bg-slate-800/50 border-amber-500/20 border">
        <CardContent className="p-3 md:p-6">
          <div className="flex items-center gap-2 mb-3">
            <Shield className="w-4 h-4 text-amber-400" />
            <h3 className="text-white font-medium text-sm md:text-base">安全策略</h3>
          </div>
          <div className="space-y-3 text-sm">
            <p className="text-slate-300">
              安全策略通过「用户组」自动关联到 API 密钥。当一个密钥属于某个用户组时，该用户组的安全策略会自动应用于该密钥的所有 API 请求。
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-slate-700/20 rounded-lg p-2.5">
                <div className="flex items-center gap-1.5 mb-1">
                  <ListChecks className="w-3 h-3 text-amber-400" />
                  <span className="text-slate-400 text-xs font-medium">模型白名单</span>
                </div>
                <p className="text-slate-500 text-xs">限制密钥可使用的模型范围，防止越权调用高成本模型</p>
              </div>
              <div className="bg-slate-700/20 rounded-lg p-2.5">
                <div className="flex items-center gap-1.5 mb-1">
                  <Shield className="w-3 h-3 text-amber-400" />
                  <span className="text-slate-400 text-xs font-medium">内容过滤</span>
                </div>
                <p className="text-slate-500 text-xs">可配置输入/输出的内容安全过滤规则</p>
              </div>
              <div className="bg-slate-700/20 rounded-lg p-2.5">
                <div className="flex items-center gap-1.5 mb-1">
                  <Zap className="w-3 h-3 text-amber-400" />
                  <span className="text-slate-400 text-xs font-medium">频率限制</span>
                </div>
                <p className="text-slate-500 text-xs">每个密钥独立的请求频率限制（次/分钟）</p>
              </div>
              <div className="bg-slate-700/20 rounded-lg p-2.5">
                <div className="flex items-center gap-1.5 mb-1">
                  <Lock className="w-3 h-3 text-amber-400" />
                  <span className="text-slate-400 text-xs font-medium">额度控制</span>
                </div>
                <p className="text-slate-500 text-xs">Token 额度限制，超额自动拒绝请求</p>
              </div>
            </div>
            <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-2.5">
              <p className="text-amber-400 text-xs">策略优先级：用户组策略 &gt; 密钥独立设置。如果密钥同时属于用户组且有独立设置，用户组策略将优先应用。</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ─── 兼容模式 Section ─────────────────────────────────────────────── */}
      <Card className="bg-slate-800/50 border-purple-500/20 border">
        <CardContent className="p-3 md:p-6">
          <div className="flex items-center gap-2 mb-3">
            <Code className="w-4 h-4 text-purple-400" />
            <h3 className="text-white font-medium text-sm md:text-base">兼容模式</h3>
          </div>
          <div className="space-y-3 text-sm">
            <p className="text-slate-300">
              兼容模式是为简化接入而设计的功能。启用后，API 密钥将直接使用系统中配置的 SDK 参数（如 API Key、Base URL 等），无需在客户端进行额外配置。
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-slate-700/20 rounded-lg p-2.5">
                <p className="text-slate-300 text-xs font-medium mb-1">适用场景</p>
                <ul className="text-slate-500 text-xs space-y-1 list-disc list-inside">
                  <li>快速验证 API 连通性</li>
                  <li>不希望暴露上游 SDK 配置</li>
                  <li>统一管理和切换后端服务</li>
                </ul>
              </div>
              <div className="bg-slate-700/20 rounded-lg p-2.5">
                <p className="text-slate-300 text-xs font-medium mb-1">开启方式</p>
                <p className="text-slate-500 text-xs">在 API 密钥管理页面创建或编辑密钥时，开启「兼容模式」开关即可。开启后该密钥的所有请求将自动使用系统级 SDK 配置。</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick Reference */}
      <Card className="bg-slate-800/50 border-emerald-500/20 border">
        <CardContent className="p-3 md:p-6">
          <h3 className="text-white font-medium mb-3 text-sm md:text-base">快速参考</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            <div>
              <span className="text-slate-500 text-xs">Base URL</span>
              <p className="text-emerald-400 font-mono text-xs md:text-sm mt-0.5 break-all">
                {typeof window !== 'undefined' ? window.location.origin : ''}/api
              </p>
            </div>
            <div>
              <span className="text-slate-500 text-xs">认证方式</span>
              <p className="text-slate-300 mt-0.5 text-xs md:text-sm">Authorization: Bearer sk-xxx</p>
            </div>
            <div>
              <span className="text-slate-500 text-xs">API 兼容</span>
              <p className="text-slate-300 mt-0.5 text-xs md:text-sm">OpenAI API v1 + Bing Search API v7</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Grouped Endpoints */}
      {groupOrder.map(groupKey => {
        const eps = grouped[groupKey];
        if (!eps || eps.length === 0) return null;
        return (
          <div key={groupKey}>
            <h3 className="text-white font-medium mb-3 text-sm md:text-base flex items-center gap-2">
              <span className="w-1 h-4 bg-emerald-500 rounded-full" />
              {groupLabels[groupKey] || groupKey}
            </h3>
            <div className="space-y-3">
              {eps.map(ep => {
                const isExpanded = expandedId === ep.id;
                const currentTab = getCodeTab(ep.id);
                return (
                  <Card key={ep.id} className="bg-slate-800/50 border-slate-700">
                    <CardHeader
                      className="p-3 md:p-4 cursor-pointer hover:bg-slate-700/30 transition-colors"
                      onClick={() => setExpandedId(isExpanded ? null : ep.id)}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 md:gap-3 min-w-0">
                          <span className={`text-xs font-mono px-1.5 py-0.5 rounded shrink-0 ${
                            ep.method === 'GET' ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'
                          }`}>
                            {ep.method}
                          </span>
                          <CardTitle className="text-white text-xs md:text-sm font-mono truncate">{ep.path}</CardTitle>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-slate-400 text-xs hidden sm:inline">{ep.name}</span>
                          {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                        </div>
                      </div>
                    </CardHeader>

                    {isExpanded && (
                      <CardContent className="p-3 pt-0 md:p-4 md:pt-0 space-y-4 border-t border-slate-700/50 mt-0 pt-4">
                        <p className="text-slate-300 text-sm">{ep.description}</p>

                        {/* Parameters */}
                        {ep.params.length > 0 && (
                          <div>
                            <h4 className="text-white text-sm font-medium mb-2">参数</h4>
                            <div className="overflow-x-auto">
                              <table className="w-full text-sm">
                                <thead>
                                  <tr className="border-b border-slate-700">
                                    <th className="text-left text-slate-400 font-medium pb-2 pr-4 text-xs">参数名</th>
                                    <th className="text-left text-slate-400 font-medium pb-2 pr-4 text-xs">类型</th>
                                    <th className="text-left text-slate-400 font-medium pb-2 pr-4 text-xs">必填</th>
                                    <th className="text-left text-slate-400 font-medium pb-2 text-xs">说明</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {ep.params.map(p => (
                                    <tr key={p.name} className="border-b border-slate-700/30">
                                      <td className="py-2 pr-4"><code className="text-emerald-400 text-xs">{p.name}</code></td>
                                      <td className="py-2 pr-4 text-slate-400 text-xs">{p.type}</td>
                                      <td className="py-2 pr-4">
                                        {p.required ? <span className="text-red-400 text-xs">是</span> : <span className="text-slate-500 text-xs">否</span>}
                                      </td>
                                      <td className="py-2 text-slate-300 text-xs">{p.description}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {/* Request Body */}
                        {ep.requestBody && (
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <h4 className="text-white text-sm font-medium">请求体</h4>
                              <button
                                onClick={() => copyCode(ep.requestBody!, `req-${ep.id}`)}
                                className="text-slate-500 hover:text-white p-1"
                              >
                                {copiedId === `req-${ep.id}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                            <pre className="bg-slate-900/80 border border-slate-700 rounded-lg p-3 text-xs text-slate-300 font-mono overflow-x-auto whitespace-pre-wrap break-all max-h-[300px] overflow-y-auto">
                              <JsonHighlight text={ep.requestBody} />
                            </pre>
                          </div>
                        )}

                        {/* Response Body */}
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="text-white text-sm font-medium">响应体</h4>
                            <button
                              onClick={() => copyCode(ep.responseBody, `res-${ep.id}`)}
                              className="text-slate-500 hover:text-white p-1"
                            >
                              {copiedId === `res-${ep.id}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                          <pre className="bg-slate-900/80 border border-slate-700 rounded-lg p-3 text-xs text-slate-300 font-mono overflow-x-auto whitespace-pre-wrap break-all max-h-[300px] overflow-y-auto">
                            <JsonHighlight text={ep.responseBody} />
                          </pre>
                        </div>

                        {/* Code Examples with Tabs */}
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => setCodeTab(prev => ({ ...prev, [ep.id]: 'curl' }))}
                                className={`px-2.5 py-1 text-xs font-medium rounded-t-lg transition-colors ${
                                  currentTab === 'curl'
                                    ? 'bg-slate-700 text-white border-b-2 border-emerald-400'
                                    : 'text-slate-500 hover:text-slate-300'
                                }`}
                              >
                                cURL
                              </button>
                              <button
                                onClick={() => setCodeTab(prev => ({ ...prev, [ep.id]: 'python' }))}
                                className={`px-2.5 py-1 text-xs font-medium rounded-t-lg transition-colors ${
                                  currentTab === 'python'
                                    ? 'bg-slate-700 text-white border-b-2 border-emerald-400'
                                    : 'text-slate-500 hover:text-slate-300'
                                }`}
                              >
                                Python
                              </button>
                            </div>
                            <button
                              onClick={() => copyCode(
                                currentTab === 'python' ? (ep.pythonExample || '') : generateCurl(ep),
                                `code-${ep.id}-${currentTab}`
                              )}
                              className="text-slate-500 hover:text-white p-1"
                            >
                              {copiedId === `code-${ep.id}-${currentTab}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                          <pre className="bg-slate-900/80 border border-slate-700 rounded-lg p-3 text-xs text-slate-300 font-mono overflow-x-auto whitespace-pre-wrap break-all max-h-[400px] overflow-y-auto">
                            {currentTab === 'python' ? (ep.pythonExample || '# Python 示例暂未提供') : generateCurl(ep)}
                          </pre>
                        </div>

                        {/* Notes */}
                        {ep.notes && (
                          <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-3">
                            <p className="text-amber-400 text-xs">{ep.notes}</p>
                          </div>
                        )}

                        {/* Try it Button */}
                        <div className="flex justify-end">
                          <button
                            onClick={() => handleTryIt(ep)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium hover:bg-emerald-500/20 transition-colors"
                          >
                            <FlaskConical className="w-3.5 h-3.5" />
                            在线测试
                          </button>
                        </div>
                      </CardContent>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* ─── 错误码 Section ─────────────────────────────────────────────── */}
      <Card className="bg-slate-800/50 border-red-500/20 border">
        <CardContent className="p-3 md:p-6">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <h3 className="text-white font-medium text-sm md:text-base">错误码参考</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700">
                  <th className="text-left text-slate-400 font-medium pb-2 pr-4 text-xs">状态码</th>
                  <th className="text-left text-slate-400 font-medium pb-2 pr-4 text-xs">说明</th>
                  <th className="text-left text-slate-400 font-medium pb-2 text-xs">详情</th>
                </tr>
              </thead>
              <tbody>
                {ERROR_CODES.map(ec => (
                  <tr key={ec.code} className="border-b border-slate-700/30">
                    <td className="py-2 pr-4">
                      <Badge
                        variant="secondary"
                        className={`text-xs font-mono px-1.5 py-0.5 ${
                          ec.code >= 500
                            ? 'bg-red-500/10 text-red-400 border-red-500/30'
                            : ec.code >= 400
                              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                              : 'bg-slate-500/10 text-slate-400 border-slate-500/30'
                        }`}
                      >
                        {ec.code}
                      </Badge>
                    </td>
                    <td className="py-2 pr-4 text-white text-xs font-medium">{ec.desc}</td>
                    <td className="py-2 text-slate-400 text-xs">{ec.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 bg-slate-900/50 border border-slate-700 rounded-lg p-3">
            <p className="text-slate-500 text-xs mb-1">错误响应格式</p>
            <pre className="text-xs text-slate-300 font-mono whitespace-pre-wrap">{`{
  "error": {
    "message": "Invalid API key provided",
    "type": "invalid_request_error",
    "code": "invalid_api_key"
  }
}`}</pre>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
